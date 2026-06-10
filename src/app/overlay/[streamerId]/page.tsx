import { OverlayClient } from "@/components/OverlayClient";

export default async function OverlayPage({
  params,
  searchParams
}: {
  params: Promise<{ streamerId: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ streamerId }, { token }] = await Promise.all([params, searchParams]);

  return <OverlayClient streamerId={streamerId} token={token ?? ""} />;
}
