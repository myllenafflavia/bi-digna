// Lê a planilha publicada (CSV) que o script do Google Ads atualiza e grava data/google.json.
// O link do CSV vem do segredo GOOGLE_ADS_CSV_URL e não é gravado nem exibido.
import fs from 'node:fs/promises';
import path from 'node:path';

const URL_CSV = (process.env.GOOGLE_ADS_CSV_URL || '').trim();
const OUT = process.env.OUT_DIR || 'data';
const log = (...a) => console.log(new Date().toISOString(), ...a);

function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(f); f = ''; }
    else if (ch === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f !== '' || row.length) { row.push(f.replace(/\r$/, '')); rows.push(row); }
  return rows.filter(r => r.length > 1 || r[0]);
}
const num = v => { const s = String(v || '').trim(); if (!s) return 0; const n = Number(s.includes(',') && !s.includes('.') ? s.replace(',', '.') : s); return isFinite(n) ? n : 0; };

async function main() {
  const file = path.join(OUT, 'google.json');
  if (!URL_CSV) { console.log('::notice title=Google Ads::Segredo GOOGLE_ADS_CSV_URL não configurado: Google Ads ignorado nesta rodada.'); return; }
  let text;
  for (let a = 0; a < 4; a++) {
    try { const r = await fetch(URL_CSV, { redirect: 'follow' }); if (!r.ok) throw new Error('HTTP ' + r.status); text = await r.text(); break; }
    catch (e) { log('falha ao ler a planilha, tentativa', a + 1, e.message); await new Promise(r => setTimeout(r, 4000 * (a + 1))); }
  }
  if (text == null) throw new Error('Não foi possível ler a planilha do Google Ads.');
  if (/^\s*<!doctype html|<html/i.test(text)) throw new Error('O link não devolveu CSV. Publique a aba "dados" como CSV (Arquivo → Compartilhar → Publicar na Web).');
  const rows = parseCSV(text); const h = rows.shift().map(x => x.trim().toLowerCase());
  const ix = k => h.indexOf(k);
  for (const k of ['data', 'campanha_id', 'campanha', 'custo', 'impressoes', 'cliques', 'conversoes']) if (ix(k) < 0) throw new Error('Coluna "' + k + '" ausente na planilha.');
  const days = {}, camps = {}; let info = {};
  for (const r of rows) {
    const d = r[ix('data')]; if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const id = r[ix('campanha_id')];
    camps[id] = [r[ix('campanha')], r[ix('tipo')] || '', r[ix('status')] || ''];
    (days[d] ||= []).push([id, Math.round(num(r[ix('custo')]) * 100), num(r[ix('impressoes')]), num(r[ix('cliques')]), num(r[ix('conversoes')]), ix('todas_conversoes') >= 0 ? num(r[ix('todas_conversoes')]) : 0]);
    if (!info.conta && ix('conta') >= 0) info = { conta: r[ix('conta')], conta_id: r[ix('conta_id')], moeda: r[ix('moeda')], fuso: r[ix('fuso')], atualizado_em: r[ix('atualizado_em')] };
  }
  const n = Object.values(days).reduce((x, a) => x + a.length, 0);
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(file, JSON.stringify({ generated_at: Date.now(), ok: true, info, camps, days }));
  console.log(`::notice title=Google Ads::Planilha lida: ${n} linhas de ${Object.keys(camps).length} campanhas, atualizada em ${info.atualizado_em || '?'}`);
}

main().catch(async e => {
  console.log('::error::Google Ads: ' + e.message);
  try { const f = path.join(OUT, 'google.json'); const prev = JSON.parse(await fs.readFile(f, 'utf8').catch(() => '{}')); await fs.writeFile(f, JSON.stringify({ ...prev, ok: false, error: e.message, failed_at: Date.now() })); } catch {}
  process.exit(1);
});
