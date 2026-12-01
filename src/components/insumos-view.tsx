"use client";

import { useMemo, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { useResource } from "@/lib/use-resource";
import { formatMoney, parsePesos } from "@/lib/format";
import { downloadXlsx } from "@/lib/excel";
import type { Ingredient, InventoryResponse, MenuResponse, RecipeRow, StockMoveRow } from "@/lib/types";
import { Modal } from "./modal";
import { useSession } from "./session";
import { NoAccess } from "./no-access";
import { IconPlus } from "./icons";

const UNITS = ["un", "kg", "g", "l", "ml"];
const KIND: Record<string, string> = { compra: "Compra", salida: "Salida", ajuste: "Ajuste", venta: "Venta", devolucion: "Devolución" };

const fmt = (n: number) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 3 }).format(n);
const money2 = (n: number) => (n < 100 && n % 1 !== 0 ? `$ ${n.toFixed(2).replace(".", ",")}` : formatMoney(Math.round(n)));
const toNum = (t: string) => Number(t.replace(",", "."));

type Dlg =
  | { k: "new" }
  | { k: "move"; ing: Ingredient; kind: "compra" | "salida" | "ajuste" }
  | { k: "hist"; ing: Ingredient }
  | { k: "recipe"; row: RecipeRow }
  | { k: "product" }
  | null;

function NewForm({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("un");
  const [category, setCategory] = useState("");
  const [minStock, setMin] = useState("");
  const [stock, setStock] = useState("");
  const [cost, setCost] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    if (name.trim().length < 2) return setErr("Escribe el nombre del insumo.");
    for (const [v, label] of [[minStock, "el aviso de mínimo"], [stock, "la cantidad que tienes hoy"], [cost, "el costo"]] as const) {
      if (v.trim() !== "" && !Number.isFinite(toNum(v))) return setErr(`En ${label} escribe solo un número (por ejemplo 10).`);
    }
    setBusy(true);
    try {
      await api("/inventory/ingredients", { method: "POST", body: JSON.stringify({ name, unit, category: category.trim() || undefined, minStock: minStock || undefined, stock: stock || undefined, cost: cost ? toNum(cost) : undefined }) });
      onDone();
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Algo salió mal.");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate>
      <h2 id="dlg-title" tabIndex={-1}>Nuevo insumo</h2>
      <div className="field"><label htmlFor="in-n">Nombre</label><input id="in-n" value={name} onChange={(e) => setName(e.target.value)} placeholder="Carne molida" /></div>
      <div className="field"><label htmlFor="in-u">Unidad</label><select id="in-u" value={unit} onChange={(e) => setUnit(e.target.value)}>{UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</select></div>
      <div className="field"><label htmlFor="in-c">Categoría (opcional)</label><input id="in-c" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Carnes, lácteos, empaques…" /></div>
      <div className="field"><label htmlFor="in-m">Avisarme cuando queden menos de…</label><input id="in-m" inputMode="decimal" placeholder="Ejemplo: 10" value={minStock} onChange={(e) => setMin(e.target.value)} /><p className="field__hint">Escribe solo un número (en {unit}). Cuando la existencia llegue a esa cantidad, te avisamos que se está acabando. Déjalo vacío si no quieres aviso.</p></div>
      <div className="field"><label htmlFor="in-s">¿Cuánto tienes hoy? (opcional)</label><input id="in-s" inputMode="decimal" placeholder="Ejemplo: 50" value={stock} onChange={(e) => setStock(e.target.value)} /><p className="field__hint">Es la cantidad que hay ahora en {unit}. Después se descuenta sola con cada venta.</p></div>
      <div className="field"><label htmlFor="in-k">Costo por unidad (opcional)</label><input id="in-k" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} /><p className="field__hint">Precio de 1 {unit}. Ejemplo: si el kilo cuesta $30.000, escribe 30000.</p></div>
      <div role="alert" className="form-error-slot">{err ? <p className="form-error">{err}</p> : null}</div>
      <div className="dialog__actions">
        <button type="button" className="btn btn--secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  );
}

function MoveForm({ ing, kind, onDone, onClose }: { ing: Ingredient; kind: "compra" | "salida" | "ajuste"; onDone: () => void; onClose: () => void }) {
  const [qty, setQty] = useState(kind === "ajuste" ? String(ing.stock) : "");
  const [cost, setCost] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const title = kind === "compra" ? "Registrar compra" : kind === "salida" ? "Registrar salida" : "Ajustar existencia";
  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    const q = toNum(qty);
    if (!Number.isFinite(q) || qty.trim() === "" || (kind !== "ajuste" && q <= 0)) return setErr("Escribe una cantidad válida.");
    if (kind === "compra" && cost.trim() === "") return setErr("Escribe el costo por unidad.");
    setBusy(true);
    try {
      await api(`/inventory/ingredients/${ing.id}/move`, { method: "POST", body: JSON.stringify({ kind, qty: q, unitCost: kind === "compra" ? toNum(cost) : undefined, note: note.trim() || undefined }) });
      onDone();
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Algo salió mal.");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate>
      <h2 id="dlg-title" tabIndex={-1}>{title}: {ing.name}</h2>
      <p className="field__hint">Hay {fmt(ing.stock)} {ing.unit} en existencia.</p>
      <div className="field"><label htmlFor="mv-q">{kind === "ajuste" ? `Existencia real contada (${ing.unit})` : `Cantidad (${ing.unit})`}</label><input id="mv-q" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
      {kind === "compra" ? <div className="field"><label htmlFor="mv-c">Costo por {ing.unit}</label><input id="mv-c" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} /><p className="field__hint">El costo del insumo se recalcula como promedio con lo que ya tenías.</p></div> : null}
      <div className="field"><label htmlFor="mv-n">Nota (opcional)</label><input id="mv-n" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder={kind === "salida" ? "Merma, consumo del personal…" : kind === "compra" ? "Proveedor o factura" : "Conteo del cierre"} /></div>
      <div role="alert" className="form-error-slot">{err ? <p className="form-error">{err}</p> : null}</div>
      <div className="dialog__actions">
        <button type="button" className="btn btn--secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  );
}

function ProductForm({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const menu = useResource<MenuResponse>("/menu");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [cat, setCat] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    if (name.trim().length < 2) return setErr("Escribe el nombre del producto.");
    const p = parsePesos(price);
    if (!(p > 0)) return setErr("Escribe el precio de venta.");
    setBusy(true);
    try {
      await api("/menu/items", { method: "POST", body: JSON.stringify({ name, price: p, categoryId: cat || undefined }) });
      onDone();
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Algo salió mal.");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate>
      <h2 id="dlg-title" tabIndex={-1}>Nuevo producto</h2>
      <p className="field__hint">Es un plato o bebida de tu carta. Después le armas la receta. Fotos y descripción las puedes agregar en Menú.</p>
      <div className="field"><label htmlFor="pr-n">Nombre</label><input id="pr-n" value={name} onChange={(e) => setName(e.target.value)} placeholder="Hamburguesa doble" /></div>
      <div className="field"><label htmlFor="pr-p">Precio de venta</label><input id="pr-p" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="25000" /></div>
      <div className="field"><label htmlFor="pr-c">Categoría (opcional)</label><select id="pr-c" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Sin categoría</option>{(menu.data?.categories ?? []).filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      <div role="alert" className="form-error-slot">{err ? <p className="form-error">{err}</p> : null}</div>
      <div className="dialog__actions">
        <button type="button" className="btn btn--secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  );
}

function History({ ing, onClose }: { ing: Ingredient; onClose: () => void }) {
  const { data, error } = useResource<StockMoveRow[]>(`/inventory/ingredients/${ing.id}/moves`);
  return (
    <div>
      <h2 id="dlg-title" tabIndex={-1}>Historial: {ing.name}</h2>
      {error ? <p className="form-error">{error}</p> : null}
      {data && data.length === 0 ? <p className="field__hint">Todavía no hay movimientos.</p> : null}
      {data && data.length > 0 ? (
        <div className="table-wrap" style={{ maxHeight: 360, overflowY: "auto" }}>
          <table className="table">
            <thead><tr><th>Fecha</th><th>Tipo</th><th className="num">Cantidad</th><th className="num">Saldo</th></tr></thead>
            <tbody>
              {data.map((m) => (
                <tr key={m.id}>
                  <td className="nowrap">{new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(m.createdAt))}</td>
                  <td>{KIND[m.kind] ?? m.kind}{m.note ? <span className="sub"> · {m.note}</span> : null}</td>
                  <td className="num">{m.qty > 0 ? "+" : ""}{fmt(m.qty)} {ing.unit}</td>
                  <td className="num">{m.balance === null ? "" : fmt(m.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className="dialog__actions"><button type="button" className="btn btn--secondary" onClick={onClose}>Cerrar</button></div>
    </div>
  );
}

function RecipeForm({ row, ingredients, onDone, onClose }: { row: RecipeRow; ingredients: Ingredient[]; onDone: () => void; onClose: () => void }) {
  const [lines, setLines] = useState<{ ingredientId: string; qty: string }[]>(row.lines.map((l) => ({ ingredientId: l.ingredientId, qty: String(l.qty) })));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const usable = ingredients.filter((i) => i.active);
  const cost = lines.reduce((s, l) => s + (usable.find((i) => i.id === l.ingredientId)?.avgCost ?? 0) * (toNum(l.qty) || 0), 0);
  const set = (i: number, patch: Partial<{ ingredientId: string; qty: string }>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr("");
    const clean = lines.filter((l) => l.ingredientId);
    if (clean.some((l) => !(toNum(l.qty) > 0))) return setErr("Escribe la cantidad de cada insumo.");
    setBusy(true);
    try {
      await api(`/inventory/recipes/${row.itemId}`, { method: "PUT", body: JSON.stringify({ lines: clean.map((l) => ({ ingredientId: l.ingredientId, qty: toNum(l.qty) })) }) });
      onDone();
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Algo salió mal.");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate>
      <h2 id="dlg-title" tabIndex={-1}>Receta: {row.name}</h2>
      <p className="field__hint">Cuánto de cada insumo lleva 1 {row.name}. Al venderlo se descuenta solo del inventario.</p>
      {usable.length === 0 ? <p className="form-error">Primero crea los insumos en la pestaña “Insumos”.</p> : null}
      {lines.map((l, i) => {
        const ing = usable.find((x) => x.id === l.ingredientId);
        return (
          <div key={i} className="hours-row__times" style={{ marginBottom: 8 }}>
            <select aria-label="Insumo" value={l.ingredientId} onChange={(e) => set(i, { ingredientId: e.target.value })}>
              <option value="">Elige un insumo…</option>
              {usable.map((u) => <option key={u.id} value={u.id} disabled={lines.some((x, k) => k !== i && x.ingredientId === u.id)}>{u.name} ({u.unit})</option>)}
            </select>
            <input aria-label="Cantidad" inputMode="decimal" style={{ width: 90 }} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} />
            <span>{ing?.unit ?? ""}</span>
            <button type="button" className="linklike" onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))}>Quitar</button>
          </div>
        );
      })}
      <p><button type="button" className="btn btn--secondary btn--sm" onClick={() => setLines((ls) => [...ls, { ingredientId: "", qty: "" }])}><IconPlus /> Agregar insumo</button></p>
      <p className="lede">Costo: <strong>{formatMoney(Math.round(cost))}</strong> · Precio: {formatMoney(row.price)} · Margen: <strong>{formatMoney(row.price - Math.round(cost))}</strong></p>
      <div role="alert" className="form-error-slot">{err ? <p className="form-error">{err}</p> : null}</div>
      <div className="dialog__actions">
        <button type="button" className="btn btn--secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? "Guardando…" : "Guardar receta"}</button>
      </div>
    </form>
  );
}

export function InsumosView() {
  const { state } = useSession();
  const isAdmin = state.status === "in" && state.user.role === "TENANT_ADMIN";
  const inv = useResource<InventoryResponse>(isAdmin ? "/inventory" : null);
  const rec = useResource<RecipeRow[]>(isAdmin ? "/inventory/recipes" : null);
  const [tab, setTab] = useState<"insumos" | "recetas">("insumos");
  const [dlg, setDlg] = useState<Dlg>(null);
  const [onlyLow, setOnlyLow] = useState(false);
  const [msg, setMsg] = useState("");

  const items = useMemo(() => (inv.data?.items ?? []).filter((i) => i.active && (!onlyLow || i.low)), [inv.data, onlyLow]);
  if (state.status !== "in") return null;
  if (!isAdmin) return <NoAccess />;

  const done = () => { setDlg(null); inv.reload(); rec.reload(); };

  async function archive(i: Ingredient) {
    try {
      await api(`/inventory/ingredients/${i.id}`, { method: "PATCH", body: JSON.stringify({ active: false }) });
      setMsg(`“${i.name}” se ocultó de la lista. Su historial se conserva.`);
      inv.reload();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "No se pudo guardar.");
    }
  }

  async function excel() {
    const all = inv.data?.items.filter((i) => i.active) ?? [];
    await downloadXlsx("inventario.xlsx", [
      {
        name: "Insumos",
        widths: [28, 16, 8, 14, 14, 16, 18],
        rows: [
          ["Insumo", "Categoría", "Unidad", "Existencia", "Mínimo", "Costo por unidad", "Valor"].map((v) => ({ value: v, bold: true })),
          ...all.map((i) => [i.name, i.category ?? "", i.unit, i.stock, i.minStock, { value: i.avgCost, money: true }, { value: i.value, money: true }]),
        ],
      },
      {
        name: "Recetas y margen",
        widths: [28, 14, 14, 14, 12],
        rows: [
          ["Producto", "Precio", "Costo", "Margen", "Margen %"].map((v) => ({ value: v, bold: true })),
          ...(rec.data ?? []).filter((r) => r.hasRecipe).map((r) => [r.name, { value: r.price, money: true }, { value: r.cost, money: true }, { value: r.margin, money: true }, r.marginPct ?? 0]),
        ],
      },
    ]);
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Insumos</h1>
          <p className="lede">Controla lo que compras, lo que gastas en cada plato y cuánto ganas.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn--secondary" onClick={excel} disabled={!inv.data}>Descargar Excel</button>
          <button type="button" className="btn btn--primary" onClick={() => setDlg({ k: "new" })}><IconPlus /> Nuevo insumo</button>
        </div>
      </header>

      {inv.error ? <p className="form-error" role="alert">{inv.error}</p> : null}
      {msg ? <div className="banner" role="status"><span>{msg}</span><button type="button" className="linklike" onClick={() => setMsg("")}>Entendido</button></div> : null}
      {inv.data && inv.data.lowCount > 0 ? (
        <div className="banner" role="status"><span>Atención: {inv.data.lowCount} {inv.data.lowCount === 1 ? "insumo está" : "insumos están"} en el mínimo o por debajo.</span><button type="button" className="linklike" onClick={() => { setTab("insumos"); setOnlyLow(true); }}>Ver cuáles</button></div>
      ) : null}
      {inv.data ? <p className="lede">Valor del inventario: <strong>{formatMoney(inv.data.totalValue)}</strong></p> : null}

      <div role="tablist" className="checks" style={{ margin: "8px 0 14px" }}>
        <button type="button" role="tab" aria-selected={tab === "insumos"} className={`btn btn--sm ${tab === "insumos" ? "btn--primary" : "btn--secondary"}`} onClick={() => setTab("insumos")}>Insumos</button>
        <button type="button" role="tab" aria-selected={tab === "recetas"} className={`btn btn--sm ${tab === "recetas" ? "btn--primary" : "btn--secondary"}`} onClick={() => setTab("recetas")}>Recetas y márgenes</button>
      </div>

      {tab === "insumos" ? (
        <>
          <label className="sound-toggle" style={{ marginBottom: 10 }}><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} /> Mostrar solo los que se están acabando</label>
          {inv.data && items.length === 0 ? <p className="field__hint">{onlyLow ? "No hay insumos por acabarse." : "Todavía no hay insumos. Crea el primero con “Nuevo insumo”."}</p> : null}
          {items.length > 0 ? (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Insumo</th><th className="num">Existencia</th><th className="num">Costo</th><th className="num">Valor</th><th>Acciones</th></tr></thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.id}>
                      <td><span className="strong">{i.name}</span>{i.category ? <span className="sub"> · {i.category}</span> : null}</td>
                      <td className="num">{fmt(i.stock)} {i.unit} {i.low ? <span className="badge badge--warn">Por acabarse</span> : null}</td>
                      <td className="num">{money2(i.avgCost)}/{i.unit}</td>
                      <td className="num">{formatMoney(i.value)}</td>
                      <td className="nowrap">
                        <button type="button" className="linklike" onClick={() => setDlg({ k: "move", ing: i, kind: "compra" })}>Compra</button>{" · "}
                        <button type="button" className="linklike" onClick={() => setDlg({ k: "move", ing: i, kind: "salida" })}>Salida</button>{" · "}
                        <button type="button" className="linklike" onClick={() => setDlg({ k: "move", ing: i, kind: "ajuste" })}>Ajustar</button>{" · "}
                        <button type="button" className="linklike" onClick={() => setDlg({ k: "hist", ing: i })}>Historial</button>{" · "}
                        <button type="button" className="linklike" onClick={() => archive(i)}>Ocultar</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : (
        <>
          {rec.error ? <p className="form-error">{rec.error}</p> : null}
          <p className="field__hint">Aquí están los productos de tu carta. Crea la receta de cada uno (qué insumos y cuánto lleva) para que el inventario se descuente solo con cada venta y veas cuánto ganas. La existencia de cada insumo la ves en la pestaña “Insumos”.</p>
          <p><button type="button" className="btn btn--secondary btn--sm" onClick={() => setDlg({ k: "product" })}><IconPlus /> Nuevo producto</button></p>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Producto</th><th className="num">Precio</th><th className="num">Costo</th><th className="num">Margen</th><th>Receta</th></tr></thead>
              <tbody>
                {(rec.data ?? []).map((r) => (
                  <tr key={r.itemId}>
                    <td className="strong">{r.name}</td>
                    <td className="num">{formatMoney(r.price)}</td>
                    <td className="num">{r.hasRecipe ? formatMoney(r.cost) : "—"}</td>
                    <td className="num">{r.hasRecipe ? `${formatMoney(r.margin)}${r.marginPct !== null ? ` (${r.marginPct}%)` : ""}` : "—"}</td>
                    <td><button type="button" className="linklike" onClick={() => setDlg({ k: "recipe", row: r })}>{r.hasRecipe ? `Editar (${r.lines.length} insumos)` : "Crear receta"}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal open={dlg !== null} onClose={() => setDlg(null)} wide={dlg?.k === "recipe" || dlg?.k === "hist"}>
        {dlg?.k === "new" ? <NewForm onDone={done} onClose={() => setDlg(null)} /> : null}
        {dlg?.k === "move" ? <MoveForm ing={dlg.ing} kind={dlg.kind} onDone={done} onClose={() => setDlg(null)} /> : null}
        {dlg?.k === "product" ? <ProductForm onDone={done} onClose={() => setDlg(null)} /> : null}
        {dlg?.k === "hist" ? <History ing={dlg.ing} onClose={() => setDlg(null)} /> : null}
        {dlg?.k === "recipe" ? <RecipeForm row={dlg.row} ingredients={inv.data?.items ?? []} onDone={done} onClose={() => setDlg(null)} /> : null}
      </Modal>
    </div>
  );
}
