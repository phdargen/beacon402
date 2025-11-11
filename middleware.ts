import { facilitator } from "@coinbase/x402";
import { Address } from "viem";
import { paymentMiddleware, Resource } from "x402-next";

const facilitatorUrl = process.env.NEXT_PUBLIC_FACILITATOR_URL as Resource;
const payTo = process.env.RESOURCE_WALLET_ADDRESS as Address;
const price = process.env.NEXT_PUBLIC_PRICE_USDC as string;

// The CDP API key ID and secret are required to use the mainnet facilitator
if (!payTo || !process.env.CDP_API_KEY_ID || !process.env.CDP_API_KEY_SECRET) {
  console.error("Missing required environment variables");
  process.exit(1);
}

// Only apply payment middleware if not in testing mode
const paymentConfig = process.env.DISABLE_X402 === "true" 
  ? {} 
  : {
      "/api/transmit": {
        price: "$" + price,
        network: "base" as const,
        config: {
          discoverable: true,
          description:
            "Beacon402 - Create a Zora content coin with custom name, symbol, and description. Payment enables coin deployment on Base network with ETH liquidity pool.",
        inputSchema: {
          bodyType: "json" as const,
          bodyFields: {
            name: {
              type: "string",
              description: "The name of the coin (e.g., 'My Awesome Coin')",
              required: true,
            },
            symbol: {
              type: "string",
              description: "The ticker symbol (e.g., 'MAC')",
              required: true,
            },
            description: {
              type: "string",
              description: "A description of the coin",
              required: true,
            },
          },
        },
        outputSchema: {
          type: "object",
          properties: {
            success: {
              type: "boolean",
              description: "Whether the coin was successfully created",
            },
            coinAddress: {
              type: "string",
              description: "The deployed coin contract address",
            },
            poolAddress: {
              type: "string",
              description: "The Uniswap pool address for the coin",
            },
            transactionHash: {
              type: "string",
              description: "Transaction hash of coin creation",
            },
            creatorAddress: {
              type: "string",
              description: "Creator wallet address",
            },
            buyerAddress: {
              type: "string",
              description: "Buyer wallet address (from x402 payment)",
            },
            name: {
              type: "string",
              description: "Coin name",
            },
            symbol: {
              type: "string",
              description: "Coin symbol",
            },
            description: {
              type: "string",
              description: "Coin description",
            },
            chainId: {
              type: "number",
              description: "Chain ID (8453 for Base)",
            },
            explorerUrl: {
              type: "string",
              description: "Block explorer URL for the transaction",
            },
            zoraUrl: {
              type: "string",
              description: "Zora URL to view the coin",
            },
            error: {
              type: "string",
              description: "Error message if creation failed",
            },
          },
          required: ["success"],
        },
      },
    },
  };

export const middleware = paymentMiddleware(
  payTo,
  paymentConfig,
  process.env.NEXT_PUBLIC_FACILITATOR_URL !== "" ? { url: facilitatorUrl } : facilitator,
);

// Configure which paths the middleware should run on
export const config = {
  matcher: ["/api/"],
  //matcher: ["/api/transmit/:path*"],
  runtime: "nodejs",
};
