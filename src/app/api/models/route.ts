import { NextResponse } from "next/server";
import { providerCatalog } from "@/lib/ai/providers";

export async function GET() {
  const providers = providerCatalog();
  return NextResponse.json({ providers, researchEnabled: Boolean(process.env.TAVILY_API_KEY?.trim()), guestPromptLimit: 5 });
}
