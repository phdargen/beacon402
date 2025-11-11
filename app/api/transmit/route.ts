import { NextRequest, NextResponse } from "next/server";
import { createZoraCoin } from "@/app/lib/createCoin";
import { type Address } from "viem";

/**
 * Extract buyer address from x402 payment header
 */
function extractBuyerAddress(request: NextRequest): string {
  const paymentHeader = request.headers.get("x-payment");

  let buyerAddress = "anonymous";

  if (paymentHeader) {
    try {
      // Try to extract address from payment header
      // The x-payment header contains base64 encoded payment data
      const decodedHeader = Buffer.from(paymentHeader, "base64").toString("utf-8");
      const paymentData = JSON.parse(decodedHeader);

      // Extract buyer address from various possible locations in the payment structure
      buyerAddress =
        paymentData?.payload?.authorization?.from ||
        paymentData?.authorization?.from ||
        paymentData?.from ||
        "paid-user";

      console.log("Transmit request from buyer:", buyerAddress);
    } catch (error) {
      console.warn("Failed to decode payment header, marking as paid-user:", error);
      buyerAddress = "paid-user";
    }
  }

  return buyerAddress;
}

/**
 * POST /api/transmit
 * Creates a Zora content coin with x402 payment protection
 * Requires payment via x402 middleware
 */
export async function POST(request: NextRequest) {
  try {
    console.log("=== Transmit API called ===");

    // Extract buyer address from x402 payment header
    let buyerAddress = extractBuyerAddress(request);

    // For testing: allow bypassing payment if DISABLE_X402 env var is set
    const testingMode = process.env.DISABLE_X402 === "true";
    
    if (testingMode && (!buyerAddress || buyerAddress === "anonymous")) {
      console.log("⚠️  Testing mode enabled - bypassing payment requirement");
      buyerAddress = "0x0000000000000000000000000000000000000000"; // Test address
    }

    if (!buyerAddress || buyerAddress === "anonymous") {
      return NextResponse.json(
        {
          success: false,
          error: "Payment required - buyer address not found",
        },
        { status: 402 }
      );
    }

    // Parse request body
    const body = await request.json();
    const { name, symbol, description } = body;

    // Validate required fields
    if (!name || !symbol || !description) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing required fields: name, symbol, and description are required",
        },
        { status: 400 }
      );
    }

    // Validate field types and lengths
    if (typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid name: must be a non-empty string",
        },
        { status: 400 }
      );
    }

    if (typeof symbol !== "string" || symbol.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid symbol: must be a non-empty string",
        },
        { status: 400 }
      );
    }

    if (typeof description !== "string" || description.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid description: must be a non-empty string",
        },
        { status: 400 }
      );
    }

    console.log("Creating coin for buyer:", buyerAddress);
    console.log("Coin parameters:", { name, symbol, description });

    // Create the coin
    const result = await createZoraCoin({
      name: name.trim(),
      symbol: symbol.trim().toUpperCase(),
      description: description.trim(),
      buyerAddress: buyerAddress as Address,
    });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error || "Failed to create coin",
        },
        { status: 500 }
      );
    }

    // Return success response with coin details
    return NextResponse.json({
      success: true,
      coinAddress: result.coinAddress,
      poolAddress: result.poolAddress,
      transactionHash: result.transactionHash,
      creatorAddress: result.creatorAddress,
      buyerAddress,
      name: result.name,
      symbol: result.symbol,
      description: result.description,
      chainId: result.chainId,
      explorerUrl: `https://basescan.org/tx/${result.transactionHash}`,
      zoraUrl: `https://zora.co/collect/base:${result.coinAddress}`,
    });
  } catch (error) {
    console.error("Error in transmit API:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}

