import { CdpClient } from "@coinbase/cdp-sdk";
import {
  createPublicClient,
  http,
  type Address,
} from "viem";
import { base, baseSepolia } from "viem/chains";
import {
  createCoinCall,
  CreateConstants,
  getCoinCreateFromLogs,
} from "@zoralabs/coins-sdk";
import { withTransactionRetry } from "./retry";

interface CreateCoinResult {
  success: boolean;
  coinAddress?: string;
  poolAddress?: string;
  transactionHash?: string;
  creatorAddress?: string;
  chainId?: number;
  error?: string;
  name?: string;
  symbol?: string;
  description?: string;
}

interface CreateCoinParams {
  name: string;
  symbol: string;
  description: string;
  buyerAddress: Address;
}

/**
 * Creates a Zora content coin using CDP smart account and sendTransaction
 *
 * @param params - The coin creation parameters
 * @returns CreateCoinResult object with success status and coin details
 */
export async function createZoraCoin(
  params: CreateCoinParams
): Promise<CreateCoinResult> {
  const { name, symbol, description, buyerAddress } = params;

  try {
    console.log("Creating Zora coin with params:", { name, symbol, description, buyerAddress });

    // Initialize CDP client
    const cdp = new CdpClient({
      apiKeyId: process.env.CDP_API_KEY_ID as string,
      apiKeySecret: process.env.CDP_API_KEY_SECRET as string,
      walletSecret: process.env.CDP_WALLET_SECRET as string,
    });

    // Get or create the owner account for coin creation
    console.log("Getting or creating owner account...");
    const owner = await cdp.evm.getOrCreateAccount({
      name: "beacon402",
    });
    console.log("Owner account address:", owner.address);

    // Determine if we're on testnet or mainnet
    const isTestnet = process.env.NEXT_PUBLIC_NETWORK === "base-sepolia";
    const chain = isTestnet ? baseSepolia : base;
    const networkName = isTestnet ? ("base-sepolia" as const) : ("base" as const);

    // Create viem public client for Base network
    const publicClient = createPublicClient({
      chain,
      transport: process.env.RPC_URL ? http(process.env.RPC_URL) : http(),
    });

    // Prepare metadata URI (simple JSON without image for now)
    // For a production app, you'd want to upload this to IPFS or use Zora's metadata builder
    const metadataJson = {
      name,
      symbol,
      description,
    };
    
    // Create a data URI for the metadata
    const metadataUri = `data:application/json;utf8,${JSON.stringify(metadataJson)}`;

    // Prepare coin creation parameters
    const coinArgs = {
      creator: owner.address as Address,
      name,
      symbol,
      metadata: {
        type: "RAW_URI" as const,
        uri: metadataUri,
      },
      currency: CreateConstants.ContentCoinCurrencies.ETH,
      chainId: chain.id,
      startingMarketCap: CreateConstants.StartingMarketCaps.LOW,
    };

    console.log("Generating coin creation transaction with createCoinCall...");

    // Use createCoinCall to generate transaction parameters
    const coinCallResult = await createCoinCall(coinArgs) as any;
    const calls = coinCallResult.calls || coinCallResult;
    const predictedCoinAddress = coinCallResult.predictedCoinAddress;

    if (predictedCoinAddress) {
      console.log("Predicted coin address:", predictedCoinAddress);
    }
    console.log("Transaction parameters:", calls[0]);

    // Send the transaction using CDP's sendTransaction with retry logic
    const txResult = await withTransactionRetry(async () => {
      return await cdp.evm.sendTransaction({
        address: owner.address,
        network: networkName,
        transaction: {
          to: calls[0].to,
          data: calls[0].data,
          value: calls[0].value,
        },
      });
    });

    console.log("Transaction sent successfully!");
    console.log("Transaction hash:", txResult.transactionHash);

    // Wait for the transaction to be confirmed onchain
    const receipt = await publicClient.waitForTransactionReceipt({
      hash: txResult.transactionHash as `0x${string}`,
    });

    console.log("Transaction confirmed!");

    // Extract coin deployment details from logs
    const coinDeployment = getCoinCreateFromLogs(receipt);

    // Extract pool address from poolKey if available
    const poolAddress = coinDeployment?.poolKey ? 
      `${coinDeployment.poolKey.currency0}-${coinDeployment.poolKey.currency1}` : 
      undefined;

    console.log("Coin creation result:", {
      hash: txResult.transactionHash,
      coinAddress: coinDeployment?.coin || predictedCoinAddress,
      poolKey: coinDeployment?.poolKey,
    });

    // Return success response
    return {
      success: true,
      coinAddress: coinDeployment?.coin || predictedCoinAddress,
      poolAddress,
      transactionHash: txResult.transactionHash,
      creatorAddress: owner.address,
      chainId: chain.id,
      name,
      symbol,
      description,
    };
  } catch (error) {
    console.error("Error creating Zora coin:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create Zora coin",
      name,
      symbol,
      description,
    };
  }
}


