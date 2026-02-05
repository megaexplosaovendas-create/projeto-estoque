// --- VARIÁVEIS GLOBAIS ---
let trendChart, distributionChart, chartLogistica;
let localInventory = [];
let localHistory = {};
let localLogs = [];
const META_DIARIA = 500;

// --- INICIALIZAÇÃO E ESCUTAS ---

// Escuta Estoque e Histórico (Firebase)
db.ref('estoque_v20').on('value', (snapshot) => {
    const data = snapshot.val();
    localInventory = (data && data.produtos) ? data.produtos : [];
    localHistory = (data && data.historico) ? data.historico : {}; -
        refreshActiveSection();
});

// Escuta Bipagem (Logs)
db.ref('log_bipagem').orderByChild('data_hora').limitToLast(100).on('value', (snapshot) => {
    localLogs = [];
    snapshot.forEach(child => { localLogs.unshift(child.val()); });

    refreshActiveSection();
});

var vendasHistorico = [];
window.vendasHistorico = vendasHistorico;

// --- 2. FUNÇÃO DE BUSCA (MYSQL) ---
async function carregarHistoricoVendas() {
    try {
        console.log("1. Buscando dados no servidor...");
        // (Adicione o ?t=...)
        const response = await fetch(`/api/vendas-historico?t=${Date.now()}`);
        const dados = await response.json();

        if (Array.isArray(dados) && dados.length > 0) {
            vendasHistorico = dados;
            console.log("2. Dados salvos! Total:", vendasHistorico.length);

            // AGORA SIM chamamos o ranking
            renderizarTop10();
        } else {
            console.warn("O servidor não retornou nenhuma venda.");
        }
    } catch (erro) {
        console.error("Erro na comunicação com o servidor:", erro);
    }
}

// --- 3. FUNÇÃO DE RENDERIZAÇÃO ---
function renderizarTop10() {
    const listaUl = document.getElementById('topProductsList');
    const seletor = document.getElementById('periodoTop10');
    if (!listaUl || !seletor) return;

    // 1. LIMPA A LISTA ANTES DE TUDO (Para o 127 não ficar grudado com o 128)
    listaUl.innerHTML = '';

    const periodo = seletor.value;
    const dados = window.vendasHistorico || [];
    const somaVendas = {};

    const agora = new Date();
    const hojeISO = agora.toLocaleDateString('sv-SE');

    // 2. PROCESSA OS DADOS (Sua lógica que já está boa)
    dados.forEach((venda) => {
        const id = venda.item_id || venda.nome_produto || "Desconhecido";
        const qtd = Number(venda.quantidade || 0);

        if (!venda.data_venda) return;
        const dataVendaStr = String(venda.data_venda).split('T')[0].trim();

        let incluir = false;
        if (periodo === 'hoje') {
            incluir = (dataVendaStr === hojeISO);
        } else {
            const dias = (periodo === 'semana') ? 7 : 30;
            const limite = new Date();
            limite.setDate(agora.getDate() - dias);
            const dtVenda = new Date(dataVendaStr + "T12:00:00");
            incluir = (dtVenda >= limite);
        }

        if (incluir && id) {
            somaVendas[id] = (somaVendas[id] || 0) + qtd;
        }
    });

    // 3. TRANSFORMA EM RANKING E ORDENA
    const ranking = Object.entries(somaVendas)
        .map(([id, total]) => ({ id, total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 10);

    // 4. DESENHA NA TELA (Versão unificada e sem duplicidade)
    if (ranking.length === 0) {
        listaUl.innerHTML = `<li style="padding:15px; color:gray; text-align:center;">Sem vendas para o período: ${periodo}.</li>`;
        return;
    }

    ranking.forEach((item, index) => {
        // Define a medalha ou a posição
        let medalha = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `<b>${index + 1}º</b>`;

        const li = document.createElement('li');

        // Estilização organizada
        li.style = "display: flex; justify-content: space-between; padding: 12px; border-bottom: 1px solid #eee; align-items: center;";

        // Conteúdo formatado
        li.innerHTML = `
            <span>${medalha} <span style="margin-left: 8px;">${item.id}</span></span> 
            <b style="color: #007bff;">${item.total} un</b>
        `;

        listaUl.appendChild(li);
    });

    console.log(`✅ Ranking atualizado: ${ranking.length} itens exibidos.`);
}



// --- NAVEGAÇÃO ---

function showSection(sectionId) {
    // Alterna visibilidade das seções
    document.querySelectorAll('.analytics-section').forEach(s => s.classList.remove('active'));
    document.getElementById(sectionId).classList.add('active');

    // Atualiza os dados da seção aberta
    refreshActiveSection();
}

function refreshActiveSection() {
    const activeSection = document.querySelector('.analytics-section.active').id;
    const selDate = document.getElementById('reportDate').value || getToday();

    if (activeSection === 'executivo') {
        atualizarDashboardExecutivo();
    } else if (activeSection === 'logistica') {
        updateSecaoLogistica();
    } else if (activeSection === 'performance') {
        if (activeSection === 'performance') {
            renderizarTop10();
        }
    }

}

// --- LÓGICA DASHBOARD EXECUTIVO ---

function atualizarDashboardExecutivo() {
    if (!localInventory || !localHistory) return;
    const hoje = getToday();

    // KPIs Estratégicos
    const itensEmRisco = localInventory.filter(p => {
        const qtd = Number(p.qty !== undefined ? p.qty : p.estoque_atual);
        return qtd > 0 && qtd < 5;
    }).length;

    const trintaDiasAtras = Date.now() - (30 * 24 * 60 * 60 * 1000);
    const itensInativos = localInventory.filter(p => {
        const log = localLogs.find(l => l.codigo_lido === p.sku);
        return !log || new Date(log.data_hora).getTime() < trintaDiasAtras;
    }).length;

    const bipesHoje = localLogs.filter(l => l.data_hora.startsWith(hoje)).length;

    const totalSaidasHoje = (localHistory[hoje] && localHistory[hoje].total) || 0;
    const estoqueTotal = localInventory.reduce((acc, p) => acc + Number(p.qty || p.estoque_atual || 0), 0);
    const giro = estoqueTotal > 0 ? ((totalSaidasHoje / estoqueTotal) * 100).toFixed(2) : "0.00";

    // Update UI
    document.getElementById('dashGiro').innerText = giro + "%";
    document.getElementById('dashRuptura').innerText = itensEmRisco;
    document.getElementById('dashBipesHoje').innerText = bipesHoje;
    document.getElementById('dashInativos').innerText = itensInativos;

    updateTrendChart(localHistory);
}

// --- LÓGICA LOGÍSTICA / EXPEDIÇÃO ---

function updateSecaoLogistica() {
    const hoje = getToday();
    const logsHoje = localLogs.filter(l => l.data_hora.startsWith(hoje));

    const total = logsHoje.length;
    const ok = logsHoje.filter(l => l.status === 'ok').length;
    const taxa = total > 0 ? ((ok / total) * 100).toFixed(1) : 100;

    // UI Bipes
    document.getElementById('totalBipesHoje').innerText = total;
    document.getElementById('totalOkHoje').innerText = ok;
    document.getElementById('taxaAssertividade').innerText = taxa + "%";

    // Alerta Visual de Assertividade
    const cardAssert = document.getElementById('cardAssertividade');
    const txtStatus = document.getElementById('txtErroStatus');
    if (taxa < 95) {
        cardAssert.style.borderLeft = "5px solid #ef4444";
        txtStatus.innerText = "Atenção: Alta taxa de erro";
        txtStatus.style.color = "#ef4444";
    } else {
        cardAssert.style.borderLeft = "5px solid #10b981";
        txtStatus.innerText = "Operação saudável";
        txtStatus.style.color = "#64748b";
    }

    // Progresso Meta
    const progresso = Math.min((total / META_DIARIA) * 100, 100).toFixed(1);
    document.getElementById('metaProgresso').innerText = progresso + "%";
    document.getElementById('barraMeta').style.width = progresso + "%";

    // Ritmo
    document.getElementById('ritmoBipagem').innerText = calcularRitmo(logsHoje);

    renderizarGraficoBarras(logsHoje);
    renderizarTabelaLogs(logsHoje);
}

// --- GRÁFICOS E TABELAS OPERACIONAIS ---
function renderizarGraficoChartJS(historico30Dias) {
    const ctx = document.getElementById('graficoVendas').getContext('2d');

    // 1. GERAR LABELS DE DATAS REAIS (O fim do "Dia 30")
    const labelsDatas = [];
    for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        labelsDatas.push(d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
    }

    // 2. LIMPAR GRÁFICO ANTERIOR (Evita sobreposição)
    if (window.meuGrafico) {
        window.meuGrafico.destroy();
    }

    // 3. CRIAR O NOVO GRÁFICO
    window.meuGrafico = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labelsDatas,
            datasets: [{
                label: 'Unidades Vendidas',
                data: historico30Dias,
                backgroundColor: '#3498db',
                borderRadius: 5,
                hoverBackgroundColor: '#2980b9'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#2c3e50',
                    titleFont: { size: 14 },
                    callbacks: {
                        label: (context) => ` Vendas: ${context.raw} unidades`
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { stepSize: 1, color: '#999' },
                    grid: { color: '#eee' }
                },
                x: {
                    ticks: { color: '#999', font: { size: 10 } },
                    grid: { display: false }
                }
            }
        }
    });
}

function renderizarTabelaLogs(logs) {
    const tbody = document.getElementById('logTbody');
    tbody.innerHTML = logs.slice(0, 15).map(l => {
        const hora = new Date(l.data_hora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const cor = l.status === 'ok' ? '#10b981' : '#ef4444';
        return `<tr><td>${hora}</td><td>${l.codigo_lido}</td><td style="color:${cor}; font-weight:bold;">${l.status.toUpperCase()}</td></tr>`;
    }).join('');
}

// --- FUNÇÕES UTILITÁRIAS ---

function getToday() {
    return new Date().toISOString().split('T')[0];
}

function calcularRitmo(logs) {
    if (logs.length < 2) return logs.length;
    const horas = logs.map(l => new Date(l.data_hora).getHours());
    const intervalo = (Math.max(...horas) - Math.min(...horas)) || 1;
    return (logs.length / intervalo).toFixed(1);
}

// Gráfico de Tendência (Dashboard)
function updateTrendChart(history) {
    const labels = []; const values = [];
    for (let i = 14; i >= 0; i--) {
        let d = new Date(); d.setDate(d.getDate() - i);
        let iso = d.toISOString().split('T')[0];
        labels.push(iso.slice(8, 10) + "/" + iso.slice(5, 7));
        values.push((history && history[iso]) ? (history[iso].total || 0) : 0);
    }
    const ctx = document.getElementById('trendChart').getContext('2d');
    if (trendChart) trendChart.destroy();
    trendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [{ label: 'Vendas', data: values, borderColor: '#0f766e', tension: 0.4, fill: true, backgroundColor: 'rgba(15, 118, 110, 0.1)' }]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}


function desenharGrafico(historico30Dias) {
    const container = document.getElementById('containerBarras');
    if (!container) {
        console.error("Erro: containerBarras não encontrado no HTML!");
        return;
    }

    // 1. LIMPEZA: Remove o gráfico anterior
    container.innerHTML = "";

    // 2. ESCALA: Descobre qual o maior valor para as barras não sumirem
    const maxVendas = Math.max(...historico30Dias, 1);

    // 3. LOOP: Cria as 30 colunas (da mais antiga para a de hoje)
    for (let i = 29; i >= 0; i--) {
        const qtd = historico30Dias[29 - i] || 0;

        // --- CÁLCULO DA DATA ---
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dia = String(d.getDate()).padStart(2, '0');
        const mes = String(d.getMonth() + 1).padStart(2, '0');
        const dataFormatada = `${dia}/${mes}`;

        // --- ESTRUTURA DA COLUNA ---
        const coluna = document.createElement('div');
        coluna.style.display = "flex";
        coluna.style.flexDirection = "column";
        coluna.style.alignItems = "center";
        coluna.style.flex = "1";
        coluna.style.height = "100%";
        coluna.style.justifyContent = "flex-end";

        // --- A BARRA ---
        const barra = document.createElement('div');
        const alturaPercent = (qtd / maxVendas) * 100;

        barra.style.width = "80%";
        barra.style.height = `${alturaPercent}%`;
        barra.style.backgroundColor = qtd > 0 ? "#3498db" : "#f1f1f1";
        barra.style.borderRadius = "2px 2px 0 0";
        barra.style.transition = "height 0.3s ease"; // Efeito visual de subida

        // Texto ao passar o mouse (Tooltip)
        barra.title = `${dataFormatada}: ${qtd} vendas`;

        // --- A DATA (LEGENDA) ---
        const legenda = document.createElement('span');
        legenda.style.fontSize = "8px";
        legenda.style.marginTop = "5px";
        legenda.style.color = "#999";
        legenda.style.fontWeight = "bold";

        // Exibe a data de 3 em 3 dias para não embolar, mas sempre mostra HOJE
        if (i % 3 === 0 || i === 0) {
            legenda.innerText = dataFormatada;
        }

        coluna.appendChild(barra);
        coluna.appendChild(legenda);
        container.appendChild(coluna);
    }
}


// --- FUNÇÃO 1: BUSCA OS DADOS ---
async function analisarProduto() {
    const sku = document.getElementById('skuSearchInput').value.trim();
    if (!sku) return alert("Digite um SKU!");

    try {
        console.log("📡 Buscando dados para:", sku);
        const response = await fetch(`/api/analytics/sku/${encodeURIComponent(sku)}`);
        const data = await response.json();

        // Ligar a visibilidade dos cards
        document.getElementById('skuResultGrid').style.display = 'grid';
        document.getElementById('detalhesAvancadosSKU').style.display = 'block';
        document.getElementById('financeiroGrid').style.display = 'grid';
        document.getElementById('estrategaGrid').style.display = 'grid';
        document.getElementById('cardGraficoPicos').style.display = 'block';

        // Preencher textos básicos
        document.getElementById('skuVendaHoje').innerText = data.vendasHoje || 0;
        document.getElementById('skuVendaMes').innerText = data.vendasMes || 0;
        document.getElementById('resFornecedor').innerText = data.fornecedor || "Não informado";

        // Cálculos Financeiros
        const vMes = data.vendasMes || 0;
        const precoVenda = parseFloat(data.precoMedio) || 0;
        const precoCusto = parseFloat(data.precoCusto) || 0;
        const ads = parseFloat(data.investimentoAds) || 0;
        const faturamento = vMes * precoVenda;
        const taxas = faturamento * 0.18;
        const lucroReal = faturamento - (vMes * precoCusto) - ads - taxas;
        const roas = ads > 0 ? (faturamento / ads).toFixed(2) : "0.00";
        const roi = ((vMes * precoCusto) + ads) > 0 ? ((lucroReal / ((vMes * precoCusto) + ads)) * 100).toFixed(1) : 0;

        // Aplicar na tela
        document.getElementById('skuLucroReal').innerText = lucroReal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        document.getElementById('skuInvestimentoAds').innerText = ads.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        document.getElementById('skuROAS').innerText = roas;
        document.getElementById('skuROI').innerText = roi + "%";
        document.getElementById('skuCustoCompra').innerText = precoCusto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

        // CHAMA O DESENHO DO GRÁFICO
        if (data.historico30Dias) {
            renderizarGraficoChartJS(data.historico30Dias);
        }

    } catch (error) {
        console.error("❌ Erro ao analisar produto:", error);
    }
}

// --- FUNÇÃO 2: DESENHA O GRÁFICO (O que estava faltando!) ---
function renderizarGraficoChartJS(historico30Dias) {
    const canvas = document.getElementById('graficoVendas');
    if (!canvas) return console.error("Canvas não encontrado!");
    
    const ctx = canvas.getContext('2d');

    // Cria as datas de hoje para trás
    const labelsDatas = [];
    for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        labelsDatas.push(d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
    }

    // Destrói gráfico antigo se existir
    if (window.meuGraficoAnalytics) {
        window.meuGraficoAnalytics.destroy();
    }

    // Cria o novo gráfico
    window.meuGraficoAnalytics = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labelsDatas,
            datasets: [{
                label: 'Unidades',
                data: historico30Dias,
                backgroundColor: 'rgba(52, 152, 219, 0.8)',
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { beginAtZero: true, ticks: { stepSize: 1 } }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
}


// Função para desenhar as barrinhas do gráfico
function renderizarBarrasHistorico(historico) {
    const container = document.getElementById('containerBarras');
    if (!container) return;

    // 1. Limpa o que tinha antes
    container.innerHTML = '';

    // 2. Garante que temos 30 dias (mesmo que vazios)
    const dados = (historico && historico.length > 0) ? historico : new Array(30).fill(0);

    // 3. Acha o maior valor para as barras serem proporcionais
    const maxVal = Math.max(...dados, 1);

    // 4. Cria cada barra
    dados.forEach((qtd, i) => {
        const alturaPercentual = (qtd / maxVal) * 100;
        const barra = document.createElement('div');

        // Estilo visual
        barra.style.flex = "1";
        barra.style.height = alturaPercentual > 0 ? `${alturaPercentual}%` : "4px";
        barra.style.backgroundColor = qtd > 0 ? "#3498db" : "#e0e0e0";
        barra.style.borderRadius = "2px 2px 0 0";
        barra.style.transition = "height 0.4s ease-in-out";
        barra.style.minWidth = "3px";

        barra.title = `Dia ${i + 1}: ${qtd} vendas`;
        container.appendChild(barra);
    });
}

// 1. Função para Identificar Produtos Zumbis (Inativos +30 dias)
function calcularInatividade() {
    const trintaDiasAtras = Date.now() - (30 * 24 * 60 * 60 * 1000);
    const container = document.getElementById('inativosList');

    // Filtramos produtos que possuem estoque mas não aparecem nos bipes recentes
    const inativos = localInventory.filter(prod => {
        const qtd = Number(prod.qty || prod.estoque_atual || 0);
        if (qtd <= 0) return false; // Se não tem estoque, não é "zumbi"

        // Busca o último log desse SKU
        const ultimoLog = localLogs.find(l => l.codigo_lido === prod.sku);
        if (!ultimoLog) return true; // Nunca bipado mas tem estoque = Inativo

        return new Date(ultimoLog.data_hora).getTime() < trintaDiasAtras;
    });

    if (inativos.length === 0) {
        container.innerHTML = "<p style='text-align:center; padding:20px;'>✅ Nenhum item parado há mais de 30 dias.</p>";
        return;
    }

    container.innerHTML = inativos.map(p => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:12px; border-bottom:1px solid #f0fdfa;">
            <div>
                <span style="font-weight:600; display:block; color:var(--text);">${p.name}</span>
                <small style="color:#64748b;">Estoque: ${p.qty || p.estoque_atual} un | SKU: ${p.sku}</small>
            </div>
            <span class="badge-inactive">ESTOQUE PARADO</span>
        </div>
    `).join('');
}

// 2. Função de Análise Profunda por SKU (Versão "Gestor Seller")
async function analisarProduto() {
    const sku = document.getElementById('skuSearchInput').value.trim();
    if (!sku) return alert("Digite um SKU!");

    try {
        console.log("📡 Buscando dados para:", sku);
        const response = await fetch(`/api/analytics/sku/${encodeURIComponent(sku)}`);

        // Se o servidor der erro 500, o código captura aqui antes de quebrar
        if (!response.ok) {
            throw new Error(`Erro do Servidor: ${response.status}`);
        }

        const data = await response.json();

        if (data.error) {
            alert("Aviso: " + data.error);
        }

        // --- 1. LIGAR A VISIBILIDADE (Todos os grids, inclusive os novos) ---
        document.getElementById('skuResultGrid').style.display = 'grid';
        document.getElementById('detalhesAvancadosSKU').style.display = 'block';

        // 🆕 LIGA OS BLOCOS FINANCEIROS
        const financeiroGrid = document.getElementById('financeiroGrid');
        if (financeiroGrid) financeiroGrid.style.display = 'grid';

        const estrategaGrid = document.getElementById('estrategaGrid');
        if (estrategaGrid) estrategaGrid.style.display = 'grid';

        document.getElementById('cardGraficoPicos').style.display = 'block';
        // document.getElementById('valorGrid').style.display = 'grid'; // Se ainda usar esse antigo

        // --- 2. PREENCHER DADOS BÁSICOS ---
        document.getElementById('skuVendaHoje').innerText = data.vendasHoje || 0;
        document.getElementById('skuVendaSemana').innerText = data.vendasSemana || 0;
        document.getElementById('skuVendaMes').innerText = data.vendasMes || 0;
        document.getElementById('skuPicoHora').innerText = data.picoHora || "--:--";

        // --- 3. BACKGROUND & LOGÍSTICA ---
        document.getElementById('resFornecedor').innerText = data.fornecedor || "Não informado";
        document.getElementById('resDataChegada').innerText = data.dataChegada || "--/--/--";
        document.getElementById('resRanking').innerText = data.ranking || "-";

        // --- 4. CÁLCULOS FINANCEIROS (A Mágica do Gestor Seller) ---
        const vMes = parseFloat(data.vendasMes) || 0;
        const precoVenda = parseFloat(data.precoMedio) || 0;
        const precoCusto = parseFloat(data.precoCusto) || 0;
        const ads = parseFloat(data.investimentoAds) || 0;
        const views = parseInt(data.visualizacoes) || 0;

        // Faturamento Bruto
        const faturamento = data.faturamentoTotal || (vMes * precoVenda);

        // Lucro Líquido: Faturamento - (Custo * Qtd) - Ads - (Taxa ~18%)
        const custoTotalProdutos = vMes * precoCusto;
        const taxaMarketplace = faturamento * 0.18;
        const lucroReal = faturamento - custoTotalProdutos - ads - taxaMarketplace;

        // ROAS (Retorno sobre ADS)
        const roas = ads > 0 ? (faturamento / ads).toFixed(2) : "0.00";

        // ROI (Retorno sobre Investimento Total: Custo + Ads)
        const investimentoTotal = custoTotalProdutos + ads;
        const roi = investimentoTotal > 0 ? ((lucroReal / investimentoTotal) * 100).toFixed(1) : 0;

        // Taxa de Conversão
        const conversao = views > 0 ? ((vMes / views) * 100).toFixed(2) : 0;

        // Ponto de Equilíbrio (Quanto vender para pagar Custo + Ads)
        // Fórmula simplificada: (Custo Unit + Ads Unit) / (1 - %Taxa)
        const custoAdsUnitario = ads / (vMes || 1);
        const pontoEquilibrio = (precoCusto + custoAdsUnitario) / (1 - 0.18);

        // --- 5. APLICAR NA TELA (Preenchendo os IDs novos) ---

        // IDs Financeiros
        setTexIfExist('skuLucroReal', lucroReal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
        setTexIfExist('skuInvestimentoAds', ads.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
        setTexIfExist('skuROAS', roas);
        setTexIfExist('skuROI', roi + "%");

        // IDs Estratégicos
        setTexIfExist('skuConversao', conversao + "%");
        setTexIfExist('skuPontoEquilibrio', pontoEquilibrio.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
        setTexIfExist('skuCustoCompra', precoCusto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));

        // IDs Antigos (Canais)
        if (data.canais) {
            setTexIfExist('vShopee', data.canais.shopee);
            setTexIfExist('vML', data.canais.ml);
            setTexIfExist('vTikTok', data.canais.tiktok);
        }

        // --- 6. GRÁFICO (Seu código original melhorado) ---
        const historico = data.historico30Dias || [];
        const container = document.getElementById('containerBarras');
        if (container) {
            container.innerHTML = '';
            const maxVal = Math.max(...historico, 1);
            historico.forEach((qtd, i) => {
                const altura = (qtd / maxVal) * 100;
                const barra = document.createElement('div');
                barra.style.flex = "1";
                barra.style.height = altura > 0 ? `${altura}%` : "4px";
                barra.style.backgroundColor = qtd > 0 ? "#3498db" : "#eee";
                barra.style.borderRadius = "2px 2px 0 0";
                barra.title = `Dia ${i + 1}: ${qtd} vendas`;
                container.appendChild(barra);
            });
            document.getElementById('txtMelhorDia').innerText = `Pico: ${Math.max(...historico)} vendas`;
        }

    } catch (error) {
        console.error("❌ Erro no Javascript:", error);
        alert("Erro ao processar dados. Verifique o console (F12).");
    }
}

// Função auxiliar para evitar erro se o ID não existir no HTML
function setTexIfExist(id, valor) {
    const el = document.getElementById(id);
    if (el) el.innerText = valor;
}


function calcularCurvaABC() {
    let vendasPorSKU = {};
    let totalGeral = 0;

    // 1. Soma todas as vendas do histórico (últimos 30 dias)
    Object.values(localHistory).forEach(dia => {
        if (dia.items) {
            Object.values(dia.items).forEach(item => {
                const sku = item.sku || item.name;
                vendasPorSKU[sku] = (vendasPorSKU[sku] || 0) + (item.qty || 0);
                totalGeral += (item.qty || 0);
            });
        }
    });

    // 2. Transforma em array e ordena do mais vendido para o menos vendido
    let ranking = Object.entries(vendasPorSKU)
        .sort((a, b) => b[1] - a[1]);

    // 3. Calcula a porcentagem acumulada e classifica
    let acumulado = 0;
    const abcResult = ranking.map(([sku, qtd]) => {
        acumulado += qtd;
        const perc = (acumulado / totalGeral) * 100;
        let classe = 'C';
        if (perc <= 80) classe = 'A';
        else if (perc <= 95) classe = 'B';

        return { sku, qtd, classe };
    });

    console.log("📊 Curva ABC Processada:", abcResult);
    return abcResult;
}


let ultimoLogCount = 0;

function monitorarNovasExpedicoes() {
    // Escuta apenas o último registro inserido no banco
    db.ref('log_bipagem').limitToLast(1).on('value', (snapshot) => {
        const logs = snapshot.val();
        if (!logs) return;

        // Pega a quantidade de itens no snapshot (geralmente 1 por causa do limit)
        const currentCount = Object.keys(logs).length;

        // Se o contador subiu, significa que um novo bipe entrou no sistema
        if (ultimoLogCount > 0 && currentCount >= ultimoLogCount) {
            console.log("⚡ Novo bipe detectado na expedição!");

            // Aqui você dispara a atualização visual
            if (typeof updateSecaoLogistica === "function") {
                updateSecaoLogistica();
            }

            // Dica: Você pode adicionar um som de "beep" aqui para o supervisor ouvir
        }
        ultimoLogCount = currentCount;
    });
}


// 1. DISPARAR BUSCA ASSIM QUE A PÁGINA CARREGAR
document.addEventListener('DOMContentLoaded', () => {
    carregarHistoricoVendas();
});

// 2. REVISAR O REFRESH ACTIVE (Para não dar erro se o MySQL atrasar)
function refreshActiveSection() {
    // ... seu código que detecta a seção ativa ...

    const activeSection = document.querySelector('.section.active')?.id;

    if (activeSection === 'performance') {
        // Se os dados do MySQL já chegaram, renderiza. 
        // Se não chegaram, o próprio carregarHistoricoVendas chamará quando terminar.
        if (vendasHistorico.length > 0) {
            renderizarTop10();
        }
    }

    // Atualiza outros gráficos do dashboard (Firebase)
    atualizarDashboardExecutivo();
}



// ... suas outras funções (renderizarTop10, etc)

// A função de busca que você vai colar agora:
window.sincronizarDados = async function () {
    try {
        console.log("🔍 Buscando vendas atualizadas...");
        const res = await fetch('/api/vendas');
        const dadosNovos = await res.json();

        if (dadosNovos && Array.isArray(dadosNovos)) {
            window.vendasHistorico = dadosNovos;
            console.log("✅ Total no banco:", window.vendasHistorico.length);
            renderizarTop10();
        }
    } catch (err) {
        console.error("Erro ao sincronizar:", err);
    }
};


async function buscarSugestoes(termo) {
    console.log("➡️ Digitação detectada:", termo);

    // Só busca se tiver 2 ou mais letras
    if (!termo || termo.length < 2) {
        const datalist = document.getElementById('skuSuggestions');
        if (datalist) datalist.innerHTML = '';
        return;
    }

    try {
        const response = await fetch(`/api/products/search?q=${encodeURIComponent(termo)}`);

        console.log("📡 Resposta do Servidor (Status):", response.status);
        const dados = await response.json();

        // Se o banco retornou erro (por causa de nomes de colunas, etc)
        if (dados.error) {
            console.error("❌ Erro no Banco:", dados.message);
            return;
        }

        const datalist = document.getElementById('skuSuggestions');
        if (!datalist) {
            console.error("❌ Erro: Elemento <datalist id='skuSuggestions'> não encontrado!");
            return;
        }

        datalist.innerHTML = ''; // Limpa as opções antigas

        // Percorre os produtos retornados do banco
        dados.forEach(prod => {
            const option = document.createElement('option');
            // Usando seus nomes de coluna reais: item_id e nome_produto
            option.value = prod.item_id;
            option.label = prod.nome_produto;
            datalist.appendChild(option);
        });

        console.log("✅ Datalist atualizado com", dados.length, "opções.");

    } catch (error) {
        console.error("❌ Erro na comunicação:", error);
    }
}


function renderizarBarrasHistorico(historico) {
    const container = document.getElementById('containerBarras');
    if (!container) {
        console.error("Container do gráfico não encontrado!");
        return;
    }

    // Limpa o gráfico anterior
    container.innerHTML = '';

    // Se não vier histórico (vazio), cria 30 dias de "vendas zero"
    const dados = (historico && historico.length > 0) ? historico : new Array(30).fill(0);

    // Descobre o maior valor para as barras serem proporcionais
    const maxVal = Math.max(...dados, 1);

    dados.forEach((qtd, i) => {
        const alturaPercentual = (qtd / maxVal) * 100;

        const barra = document.createElement('div');

        // Estilo da barra (Azul se vendeu, Cinza se 0)
        barra.style.flex = "1";
        barra.style.height = alturaPercentual > 0 ? `${alturaPercentual}%` : "3px";
        barra.style.backgroundColor = qtd > 0 ? "#3498db" : "#e0e0e0";
        barra.style.borderRadius = "2px 2px 0 0";
        barra.style.transition = "height 0.4s ease";
        barra.style.minWidth = "4px";

        // Tooltip (balãozinho ao passar o mouse)
        barra.title = `Dia ${i + 1}: ${qtd} vendas`;

        container.appendChild(barra);
    });

    // Atualiza o texto do Melhor Dia
    const pico = Math.max(...dados);
    const txtMelhor = document.getElementById('txtMelhorDia');
    if (txtMelhor) txtMelhor.innerText = `Melhor dia: ${pico} vendas`;
}



// --- NO FRONTEND (analytics.js ou similar) ---
function atualizarGrafico(dadosDoBackend) {
    // Criar as datas dinamicamente (05/02, 04/02...)
    const labelsReais = [];
    for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        labelsReais.push(d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
    }

    const ctx = document.getElementById('meuGrafico').getContext('2d');

    // IMPORTANTE: Destruir o gráfico velho para ele não "guardar" as labels antigas
    if (window.instanciaGrafico) {
        window.instanciaGrafico.destroy();
    }

    window.instanciaGrafico = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labelsReais, // <--- Aqui as datas corretas (05/02)
            datasets: [{
                label: 'Vendas',
                data: dadosDoBackend, // O array hist30 que vem do servidor
                backgroundColor: '#3498db'
            }]
        },
        options: {
            plugins: {
                tooltip: {
                    callbacks: {
                        // Isso garante que ao passar o mouse, ele mostre a data e o valor
                        title: (items) => `Data: ${items[0].label}`
                    }
                }
            }
        }
    });
}