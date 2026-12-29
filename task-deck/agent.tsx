import { experimental_ProviderIcon as ProviderIcon } from "@get-bb/plugin-sdk/app";

export function agentName(
  providers: readonly { id: string; displayName: string }[],
  providerId: string,
) {
  return providers.find((p) => p.id === providerId)?.displayName ?? providerId;
}

export function AgentMark({
  providers,
  providerId,
  className,
}: {
  providers: readonly {
    id: string;
    displayName: string;
    logoUrl?: string | null;
  }[];
  providerId: string;
  className?: string;
}) {
  const agent = providers.find((p) => p.id === providerId),
    name = agentName(providers, providerId);
  return (
    <span
      title={"Агент · " + name}
      className="inline-flex shrink-0 items-center"
    >
      <ProviderIcon
        providerKind="agent"
        provider={agent ?? { id: providerId }}
        fallback="Bot"
        className={className}
        aria-label={"Агент · " + name}
      />
    </span>
  );
}
