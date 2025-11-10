import { CdpClient } from "@coinbase/cdp-sdk";
import {
  createPublicClient,
  createWalletClient,
  http,
  type Address,
  type Chain,
  type WalletClient,
  type PublicClient,
} from "viem";
import { base } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import {
  createCoin,
  CreateConstants,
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
 * Creates a Zora content coin using CDP smart account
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
      name: "beacon402-coin-creator",
    });
    console.log("Owner account address:", owner.address);

    // Create viem public client for Base network
    const publicClient: PublicClient = createPublicClient({
      chain: base,
      transport: process.env.RPC_URL ? http(process.env.RPC_URL) : http(),
    });

    // Export the private key from CDP owner account
    console.log("Exporting private key from CDP account...");
    const exportResult = await owner.export();
    
    if (!exportResult.privateKey) {
      throw new Error("Failed to export private key from CDP account");
    }

    // Create viem account from private key
    const account = privateKeyToAccount(exportResult.privateKey as `0x${string}`);
    
    // Create viem wallet client
    const walletClient: WalletClient = createWalletClient({
      account,
      chain: base as Chain,
      transport: process.env.RPC_URL ? http(process.env.RPC_URL) : http(),
    });

    console.log("Wallet client created with address:", walletClient.account?.address);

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
      chainId: base.id,
      startingMarketCap: CreateConstants.StartingMarketCaps.LOW,
    };

    console.log("Creating coin with args:", coinArgs);

    // Create the coin using Zora SDK with retry logic
    const result = await withTransactionRetry(async () => {
      return await createCoin({
        call: coinArgs,
        walletClient,
        publicClient,
      });
    });

    console.log("Coin creation result:", {
      hash: result.hash,
      coinAddress: result.address,
      poolAddress: result.deployment?.poolAddress,
    });

    // Return success response
    return {
      success: true,
      coinAddress: result.address || result.deployment?.coin,
      poolAddress: result.deployment?.poolAddress,
      transactionHash: result.hash,
      creatorAddress: owner.address,
      chainId: base.id,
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

