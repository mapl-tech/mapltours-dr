/**
 * Proof for the official MCP Registry that mapltoursdr.com owns the
 * com.mapltoursdr/* server names (HTTP authentication,
 * https://modelcontextprotocol.io/registry/authentication). It serves only the
 * PUBLIC half of an Ed25519 key, and the private half never enters this
 * repository.
 *
 * This site's own pair, made Dec 13 2026 when the connector was published
 * (owner: "do this", of publishing the booking tools to the registry). The
 * private half is ~/.config/mapltoursdr/mcp-registry-key.pem on the owner's
 * Mac (mode 600), as Jamaica's lives in ~/.config/mapltours; MAPL Tours
 * Jamaica's key proves mapltours.com only and is never used here. To publish
 * a new version: `mcp-publisher login http --domain mapltoursdr.com` with that
 * key's seed in hex (MCP_PRIVATE_KEY), then `mcp-publisher publish` in mcp/.
 */
export const dynamic = 'force-static'

const PUBLIC_KEY: string | null = '9ptaYR+odNFhVmsBN4cLuZp3aQn2U8kjtF7d4gfnea4='

export function GET(): Response {
  if (!PUBLIC_KEY) return new Response('Not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  return new Response(`v=MCPv1; k=ed25519; p=${PUBLIC_KEY}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}
