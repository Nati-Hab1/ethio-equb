import PageHeader from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui";
import AssistantChat from "@/components/ai/AssistantChat";
import { requireUser } from "@/lib/auth/session";
import { aiConfigured, aiFallbackModelId, aiModelId } from "@/lib/ai/model";

export const metadata = { title: "AI Assistant" };

export default async function AssistantPage() {
  await requireUser();
  const configured = aiConfigured();
  return (
    <>
      <PageHeader
        title="AI Assistant"
        subtitle="Ask about your Equbs in English or Amharic. It can read your own Equb records but can never pay, sign or change anything."
      />
      {!configured ? (
        <Alert tone="warning">The AI assistant is not configured on this server (GOOGLE_GENERATIVE_AI_API_KEY is missing). Dashboard summaries still work using rule-based text.</Alert>
      ) : (
        <AssistantChat model={aiModelId()} fallbackModel={aiFallbackModelId()} />
      )}
    </>
  );
}
