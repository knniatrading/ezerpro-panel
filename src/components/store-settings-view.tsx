"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { api, ApiError } from "@/lib/api";
import { useResource } from "@/lib/use-resource";
import { parsePesos } from "@/lib/format";
import { tenantOrigin } from "@/lib/tenant-url";
import { useSession } from "./session";
import { NoAccess } from "./no-access";
import type { MenuResponse, StoreHours } from "@/lib/types";

const DAYS: [keyof StoreHours, string][] = [["lun", "Lunes"], ["mar", "Martes"], ["mie", "Miércoles"], ["jue", "Jueves"], ["vie", "Viernes"], ["sab", "Sábado"], ["dom", "Domingo"]];
const TYPES: [string, string][] = [["mesa", "Pedidos desde la mesa"], ["recoger", "Recoger en el local"], ["domicilio", "Domicilio"]];
const PAYS: [string, string][] = [["efectivo", "Efectivo"], ["transferencia", "Transferencia"], ["tarjeta", "Tarjeta (datáfono)"], ["billetera", "Billetera digital"]];

function defaultHours(): StoreHours {
  const d = { closed: false, open: "09:00", close: "21:00" };
  return Object.fromEntries(DAYS.map(([k]) => [k, { ...d }])) as StoreHours;
}

async function shrinkCover(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Usa una imagen PNG, JPG o WEBP.");
  const bmp = await createImageBitmap(file);
  for (const [w, q] of [[900, 0.8], [700, 0.7], [520, 0.6], [400, 0.5]] as [number, number][]) {
    const k = Math.min(1, w / bmp.width);
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", q);
    if (url.length <= 200000) return url;
  }
  throw new Error("La imagen es muy pesada. Prueba con una más simple.");
}

export function StoreSettingsView() {
  const { state } = useSession();
  const isAdmin = state.status === "in" && state.user.role === "TENANT_ADMIN";
  const { data, error, reload } = useResource<MenuResponse>(isAdmin ? "/menu" : null);
  const [useHours, setUseHours] = useState(false);
  const [hours, setHours] = useState<StoreHours>(defaultHours());
  const [minOrder, setMinOrder] = useState("0");
  const [types, setTypes] = useState<string[]>([]);
  const [pays, setPays] = useState<string[]>([]);
  const [whatsapp, setWhatsapp] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [slogan, setSlogan] = useState("");
  const [cover, setCover] = useState<string | null | undefined>(undefined); // undefined = sin cambios
  const [hasCover, setHasCover] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState("");
  const [qr, setQr] = useState("");

  const tenantHost = state.status === "in" ? state.user.tenant?.host : undefined;
  useEffect(() => setOrigin(tenantOrigin(tenantHost)), [tenantHost]);
  useEffect(() => {
    if (!origin) return;
    QRCode.toDataURL(origin, { margin: 1, width: 360, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(""));
  }, [origin]);

  useEffect(() => {
    const s = data?.store;
    if (!s) return;
    setUseHours(!!s.openHours);
    setHours(s.openHours ?? defaultHours());
    setMinOrder(String(s.minOrder ?? 0));
    setTypes(s.orderTypes);
    setPays(s.payMethods);
    setWhatsapp(s.whatsapp ?? "");
    setPhone(s.phone ?? "");
    setAddress(s.address ?? "");
    setCity(s.city ?? "");
    setSlogan(s.slogan ?? "");
    setHasCover(!!s.cover);
    setCover(undefined);
  }, [data]);

  if (state.status !== "in") return null;
  if (!isAdmin) return <NoAccess />;

  const toggle = (list: string[], set: (v: string[]) => void, k: string) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const setDay = (k: keyof StoreHours, patch: Partial<StoreHours[keyof StoreHours]>) => setHours((h) => ({ ...h, [k]: { ...h[k], ...patch } }));

  async function pickCover(f: File | undefined) {
    setErr("");
    if (!f) return;
    try {
      setCover(await shrinkCover(f));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "No se pudo leer la imagen.");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    if (types.length === 0) return setErr("Elige al menos una forma de recibir pedidos.");
    if (pays.length === 0) return setErr("Elige al menos una forma de pago.");
    const body: Record<string, unknown> = {
      openHours: useHours ? hours : null,
      minOrder: parsePesos(minOrder),
      orderTypes: types,
      payMethods: pays,
      whatsapp: whatsapp.trim() || null,
      phone: phone.trim() || null,
      address: address.trim() || null,
      city: city.trim() || null,
      slogan: slogan.trim() || null,
    };
    if (cover !== undefined) body.cover = cover;
    setBusy(true);
    try {
      await api("/menu/settings", { method: "PATCH", body: JSON.stringify(body) });
      setMsg("Listo: los cambios ya están en tu tienda.");
      reload();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Mi tienda</h1>
          <p className="lede">Así recibe pedidos tu negocio por internet: horario, formas de pago, contacto y portada.</p>
        </div>
      </header>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <form onSubmit={save} className="card" style={{ display: "grid", gap: 18, maxWidth: 720 }}>
        <fieldset>
          <legend>Horario de atención</legend>
          <label className="checks"><input type="checkbox" checked={useHours} onChange={(e) => setUseHours(e.target.checked)} /> Cerrar la tienda fuera de horario</label>
          <p className="field__hint">Si lo dejas apagado, la tienda recibe pedidos a cualquier hora (mientras no la pauses).</p>
          {useHours ? (
            <div className="hours-grid">
              {DAYS.map(([k, label]) => (
                <div key={k} className="hours-row">
                  <strong>{label}</strong>
                  <div className="hours-row__times">
                    <label className="sound-toggle"><input type="checkbox" checked={!hours[k].closed} onChange={(e) => setDay(k, { closed: !e.target.checked })} /> Abre</label>
                    {!hours[k].closed ? (
                      <>
                        <input type="time" aria-label={`${label}: abre`} value={hours[k].open} onChange={(e) => setDay(k, { open: e.target.value })} />
                        <span>a</span>
                        <input type="time" aria-label={`${label}: cierra`} value={hours[k].close} onChange={(e) => setDay(k, { close: e.target.value })} />
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
              <p className="field__hint">Si cierras después de medianoche, pon la hora de cierre menor (por ejemplo, de 6:00 p. m. a 2:00 a. m.).</p>
            </div>
          ) : null}
        </fieldset>

        <fieldset>
          <legend>¿Cómo reciben pedidos tus clientes?</legend>
          <div className="checks">
            {TYPES.map(([k, l]) => <label key={k}><input type="checkbox" checked={types.includes(k)} onChange={() => toggle(types, setTypes, k)} /> {l}</label>)}
          </div>
        </fieldset>

        <fieldset>
          <legend>Formas de pago que ofreces</legend>
          <div className="checks">
            {PAYS.map(([k, l]) => <label key={k}><input type="checkbox" checked={pays.includes(k)} onChange={() => toggle(pays, setPays, k)} /> {l}</label>)}
          </div>
          <p className="field__hint">El cliente elige cómo quiere pagar; el cobro lo registras tú al entregar.</p>
        </fieldset>

        <div className="field">
          <label htmlFor="st-min">Pedido mínimo (domicilio y recoger)</label>
          <input id="st-min" inputMode="numeric" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
          <p className="field__hint">Escribe 0 si no hay mínimo.</p>
        </div>

        <fieldset>
          <legend>Contacto y presentación</legend>
          <div className="field"><label htmlFor="st-wa">WhatsApp</label><input id="st-wa" inputMode="tel" placeholder="300 123 4567" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} /></div>
          <div className="field"><label htmlFor="st-ph">Teléfono</label><input id="st-ph" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="field"><label htmlFor="st-ad">Dirección</label><input id="st-ad" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
          <div className="field"><label htmlFor="st-ci">Ciudad</label><input id="st-ci" value={city} onChange={(e) => setCity(e.target.value)} /></div>
          <div className="field"><label htmlFor="st-sl">Frase corta del negocio</label><input id="st-sl" maxLength={120} placeholder="Las mejores hamburguesas del barrio" value={slogan} onChange={(e) => setSlogan(e.target.value)} /></div>
          <div className="field">
            <label htmlFor="st-cv">Foto de portada</label>
            <input id="st-cv" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => pickCover(e.target.files?.[0])} />
            {cover ? <img src={cover} alt="Vista previa de la portada" style={{ maxWidth: 320, borderRadius: 10, marginTop: 8 }} /> : null}
            {(hasCover && cover === undefined) || cover ? (
              <button type="button" className="linklike" onClick={() => { setCover(null); setHasCover(false); }}>Quitar portada</button>
            ) : null}
          </div>
        </fieldset>

        {err ? <p className="form-error" role="alert">{err}</p> : null}
        {msg ? <p className="form-ok" role="status">{msg}</p> : null}
        <div><button type="submit" className="btn btn--primary" disabled={busy}>{busy ? "Guardando…" : "Guardar cambios"}</button></div>
      </form>

      <section className="card" style={{ maxWidth: 720, marginTop: 18 }}>
        <h2>Código QR de tu tienda</h2>
        <p className="lede">Ponlo en el mostrador, en empaques o en redes: el cliente lo escanea y pide.</p>
        {qr ? <img src={qr} alt="Código QR de tu tienda" width={180} height={180} /> : null}
        <p className="field__hint">{origin}</p>
        {qr ? <p><a className="btn btn--secondary btn--sm" href={qr} download="qr-tienda.png">Descargar QR</a></p> : null}
      </section>
    </div>
  );
}
