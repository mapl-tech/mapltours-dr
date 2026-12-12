/**
 * Proof for the official MCP Registry that mapltoursdr.com owns the
 * com.mapltoursdr/* server names (HTTP authentication,
 * https://modelcontextprotocol.io/registry/authentication). It serves only the
 * PUBLIC half of an Ed25519 key, and the private half never enters this
 * repository.
 *
 * No key yet: MAPL Tours Jamaica's key proves mapltours.com only. When the
 * owner registers this site's connector, generate a new pair, keep the private
 * key off the repo (as Jamaica's lives in ~/.config/mapltours), and put its
 * public half in PUBLIC_KEY below.
 */
export const dynamic = 'force-static'

const PUBLIC_KEY: string | null = null

export function GET(): Response {
  if (!PUBLIC_KEY) return new Response('Not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  return new Response(`v=MCPv1; k=ed25519; p=${PUBLIC_KEY}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}
