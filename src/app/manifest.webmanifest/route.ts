import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/** Manifiesto de la app instalable: nombre y color del negocio según la dirección desde la que se abre. */
export async function GET(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(",")[0].trim().toLowerCase();
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  let name = "EzerPro";
  let color = "#10283a";
  try {
    const bases = [process.env.API_PROXY_TARGET, "http://ezerpro-api:3000", `${proto}://${host}/api`].filter(Boolean) as string[];
    for (const b of bases) {
      try {
        const r = await fetch(`${b}/public/tenant?host=${encodeURIComponent(host)}`, { cache: "no-store", signal: AbortSignal.timeout(2500) });
        if (!r.ok) continue;
        const t = (await r.json()) as { name?: string; brandColor?: string | null };
        if (t?.name) name = t.name;
        if (t?.brandColor && /^#[0-9a-fA-F]{6}$/.test(t.brandColor)) color = t.brandColor;
        break;
      } catch {
        /* se prueba la siguiente dirección */
      }
    }
  } catch {
    /* se usan los valores por defecto */
  }
  const initial = encodeURIComponent((name.trim()[0] ?? "E").toUpperCase());
  const svg = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'><rect width='512' height='512' rx='96' fill='${color}'/><text x='256' y='350' font-size='300' font-family='Arial,sans-serif' font-weight='700' text-anchor='middle' fill='white'>${decodeURIComponent(initial)}</text></svg>`)}`;
  const body = {
    name,
    short_name: name.slice(0, 12),
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: color,
    lang: "es",
    icons: [{ src: "/pwa-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }, { src: svg, sizes: "512x512", type: "image/svg+xml", purpose: "maskable" }],
  };
  return new NextResponse(JSON.stringify(body), { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=300" } });
}
