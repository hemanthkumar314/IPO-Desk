export type ChatGPTUser = {
  userId: string;
  displayName: string;
  email: string;
  fullName: string | null;
};

// Vercel has no Sites identity gateway. Browser-local mode stays available.
export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  return null;
}
