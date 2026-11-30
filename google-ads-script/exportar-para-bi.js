/**
 * BI Digna · exporta o desempenho do Google Ads para uma planilha.
 * Cole em Google Ads → Ferramentas → Ações em massa → Scripts → (+) Novo script,
 * autorize, rode uma vez e agende para "A cada hora".
 *
 * Na primeira execução, deixe PLANILHA_URL vazio: o script cria a planilha e mostra
 * o link em "Registros". Depois, cole esse link em PLANILHA_URL e salve.
 */
var PLANILHA_URL = '';          // ex.: 'https://docs.google.com/spreadsheets/d/.../edit'
var DATA_INICIO = '2025-01-01'; // início do histórico (formato AAAA-MM-DD)
var CONTA_ID = '';              // só se o script estiver numa conta de administrador (MCC): ID da conta do Digna, ex.: '123-456-7890'

function main() {
  if (CONTA_ID && typeof AdsManagerApp !== 'undefined') {
    var contas = AdsManagerApp.accounts().withIds([CONTA_ID]).get();
    if (!contas.hasNext()) throw new Error('Conta ' + CONTA_ID + ' não encontrada sob esta conta de administrador.');
    AdsManagerApp.select(contas.next());
  }
  var conta = AdsApp.currentAccount();
  var fuso = conta.getTimeZone();
  var hoje = Utilities.formatDate(new Date(), fuso, 'yyyy-MM-dd');
  var agora = Utilities.formatDate(new Date(), fuso, "yyyy-MM-dd'T'HH:mm:ss");

  var consulta =
    'SELECT segments.date, campaign.id, campaign.name, campaign.advertising_channel_type, campaign.status, ' +
    'metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.all_conversions ' +
    "FROM campaign WHERE segments.date BETWEEN '" + DATA_INICIO + "' AND '" + hoje + "' AND metrics.impressions > 0";

  var linhas = [['data', 'campanha_id', 'campanha', 'tipo', 'status', 'custo', 'impressoes', 'cliques',
                 'conversoes', 'todas_conversoes', 'conta', 'conta_id', 'moeda', 'fuso', 'atualizado_em']];
  var resultado = AdsApp.search(consulta);
  while (resultado.hasNext()) {
    var r = resultado.next();
    linhas.push([
      r.segments.date, String(r.campaign.id), r.campaign.name, r.campaign.advertisingChannelType, r.campaign.status,
      String(Number(r.metrics.costMicros || 0) / 1e6), String(Number(r.metrics.impressions || 0)),
      String(Number(r.metrics.clicks || 0)), String(Number(r.metrics.conversions || 0)),
      String(Number(r.metrics.allConversions || 0)),
      conta.getName(), conta.getCustomerId(), conta.getCurrencyCode(), fuso, agora
    ]);
  }

  var planilha = PLANILHA_URL ? SpreadsheetApp.openByUrl(PLANILHA_URL) : SpreadsheetApp.create('BI Digna · Google Ads');
  var aba = planilha.getSheetByName('dados') || planilha.insertSheet('dados');
  aba.clear();
  // texto puro: evita que a planilha troque o ponto decimal por vírgula no CSV
  var faixa = aba.getRange(1, 1, linhas.length, linhas[0].length);
  faixa.setNumberFormat('@');
  faixa.setValues(linhas);
  Logger.log('Linhas gravadas: ' + (linhas.length - 1));
  Logger.log('Planilha: ' + planilha.getUrl());
}
