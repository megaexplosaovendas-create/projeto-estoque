/**
 * 📦 ARQUIVO: front/js/app.js
 * Integrado com as rotas: /add, /edit/:item_id, /delete/:item_id
 */


const firebaseConfig = {
    apiKey: "AIzaSyA52IzFDAiypMvF-QJI6jJ2KBCULbqeLhY",
    authDomain: "controle-de-estoque-4a308.firebaseapp.com",
    projectId: "controle-de-estoque-4a308",
    storageBucket: "controle-de-estoque-4a308.firebasestorage.app",
    messagingSenderId: "655351492602",
    appId: "1:655351492602:web:970909d2f040a34d167e43",
    databaseURL: "https://controle-de-estoque-4a308-default-rtdb.firebaseio.com/"
};

// --- SISTEMA DE LOG EM TEMPO REAL PARA UPLOAD ---
(function () {
    const logDiv = document.getElementById('log');
    if (!logDiv) return;

    const originalLog = console.log;

    // 1. Interceptador de Logs (Apenas para exibir as linhas no log)
    console.log = function (...args) {
        originalLog.apply(console, args);

        const message = args.map(arg => typeof arg === 'object' ? (Array.isArray(arg) ? `Array(${arg.length})` : JSON.stringify(arg)) : arg).join(' ');

        if (message.includes('Analytics:') || message.includes('Dados carregados')) {
            const linha = document.createElement('div');
            linha.style.padding = "2px 5px";
            linha.style.borderLeft = "3px solid #0f766e";
            linha.style.fontSize = "0.85em";
            linha.style.color = message.includes('✅') ? "#10b981" : "inherit";
            linha.textContent = `> ${message}`;
            logDiv.insertBefore(linha, logDiv.firstChild);

            // Limite de linhas para não pesar
            if (logDiv.childNodes.length > 50) logDiv.removeChild(logDiv.lastChild);
        }
    };

    // 2. FUNÇÃO GLOBAL PARA O RESUMO (Você chama ela lá no final do PDF)
    window.gerarResumoFinalLog = function (quantidade) {
        const resumo = document.createElement('div');
        resumo.style.cssText = "background: linear-gradient(90deg, #134e4a, #0f766e); color: white; padding: 12px; margin: 10px 0; border-radius: 8px; font-weight: bold; border-left: 6px solid #2dd4bf; box-shadow: 0 4px 10px rgba(0,0,0,0.1);";

        resumo.innerHTML = `
            <div style="display:flex; align-items:center; gap:10px;">
                <span style="font-size: 1.5em;">📦</span>
                <div>
                    <div style="font-size: 1.1em;">Leitura Concluída</div>
                    <div style="color: #2dd4bf; font-size: 0.9em;">Volume Total: ${quantidade} itens processados na Base V20</div>
                </div>
            </div>
        `;
        logDiv.insertBefore(resumo, logDiv.firstChild);
    };
})();

// Garante que o botão "Novo Produto" do HTML consiga encontrar a função
window.openModal = function () {
    console.log("Abrindo modal para novo item...");
    const modal = document.getElementById('modal');

    if (modal) {
        // Exibe o modal
        modal.style.display = 'flex';

        // LIMPEZA CRUCIAL: Limpa o ID de edição para o sistema entender que é um NOVO produto
        if (document.getElementById('editIndex')) document.getElementById('editIndex').value = "";

        // Limpa os outros campos
        if (document.getElementById('inpName')) document.getElementById('inpName').value = "";
        if (document.getElementById('inpAliases')) document.getElementById('inpAliases').value = "";
        if (document.getElementById('inpQty')) document.getElementById('inpQty').value = "";

        // Altera o título para não confundir com edição
        if (document.getElementById('modalTitle')) document.getElementById('modalTitle').innerText = "Novo Produto";

        // Coloca o cursor no nome automaticamente
        setTimeout(() => {
            if (document.getElementById('inpName')) document.getElementById('inpName').focus();
        }, 100);
    } else {
        console.error("Erro: Elemento 'modal' não encontrado no HTML.");
    }
};


if (typeof firebase !== 'undefined' && !firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const API_URL = '/products';


// --- 1. INICIALIZAÇÃO ---
document.addEventListener('DOMContentLoaded', () => {
    carregarProdutos();
});

// --- 2. CONEXÃO COM O BACKEND ---

// BUSCAR (GET /products)
// 1. Declare a variável globalmente no topo do arquivo
let listaProdutos = [];

async function carregarProdutos() {
    try {
        const res = await fetch(API_URL);
        const dados = await res.json();

        // 2. Preencha a variável global (sem usar 'let' ou 'const' aqui dentro)
        listaProdutos = dados.map(p => ({
            ...p,
            item_id: (p.item_id || p.id || "").toString().trim(),
            nome_produto: p.nome_produto || p.display || "Sem Nome",
            estoque_atual: Number(p.estoque_atual || 0)
        }));

        console.log("📦 Dados carregados:", listaProdutos);
        render();
    } catch (error) {
        console.error("Erro ao carregar:", error);
    }
}

// CRIAR (POST /products/add)
async function criarProdutoBackend(produto) {
    try {
        const res = await fetch(`${API_URL}/add`, { // Ajustado para /add
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(produto)
        });

        const resposta = await res.json();

        if (res.ok && resposta.success) {
            showToast('Produto cadastrado com sucesso!', 'success');
            closeModal();
            carregarProdutos();
        } else {
            alert("Erro ao salvar: " + (resposta.error || "Erro desconhecido"));
        }
    } catch (error) {
        console.error("Erro de rede:", error);
        alert("Erro de conexão. O servidor está rodando?");
    }
}

// ATUALIZAR ESTOQUE (PUT /products/edit/:item_id)
async function atualizarEstoqueBackend(item_id, novaQtd) {
    try {
        const res = await fetch(`${API_URL}/edit/${item_id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estoque_atual: novaQtd })
        });

        const resposta = await res.json();

        if (!res.ok || !resposta.success) throw new Error('Erro ao atualizar');

        // 1. Atualiza o dado na memória local
        const produto = listaProdutos.find(p => p.item_id === item_id);
        if (produto) {
            produto.estoque_atual = novaQtd;

            // 2. ✅ AQUI ESTÁ O SEGREDO:
            // Em vez de renderRow(item_id), chamamos render()
            // Isso faz com que o produto "pule" para a lista lateral na hora!
            render();
        }
    } catch (error) {
        showToast('Falha ao atualizar estoque.', 'error');
        carregarProdutos();
    }
}

// DELETAR (DELETE /products/delete/:item_id)
async function deletarProdutoBackend(item_id) {
    if (!confirm(`Tem certeza que deseja excluir o item ${item_id}?`)) return;

    try {
        const res = await fetch(`${API_URL}/delete/${item_id}`, { // Ajustado para /delete/:item_id
            method: 'DELETE'
        });
        const resposta = await res.json();

        if (res.ok && resposta.success) {
            showToast('Produto excluído.', 'success');
            carregarProdutos();
        } else {
            alert("Erro ao excluir: " + (resposta.error || "Erro desconhecido"));
        }
    } catch (error) {
        console.error(error);
    }
}

// --- 3. BOTÃO SALVAR ---

async function saveProduct() {
    const idOriginal = document.getElementById('editIndex').value;
    const nome = document.getElementById('inpName').value;

    // Se for uma EDIÇÃO, mostramos o modal de confirmação primeiro
    if (idOriginal) {
        document.getElementById('confirmMessage').innerText = `Deseja salvar as alterações de "${nome}"?`;
        document.getElementById('confirmModal').style.display = 'flex';

        // Configuramos o botão "Sim"
        document.getElementById('btnConfirmYes').onclick = async () => {
            document.getElementById('confirmModal').style.display = 'none';
            await executarEnvioDados(); // Função que realmente envia
        };

        // Configuramos o botão "Não"
        document.getElementById('btnConfirmNo').onclick = () => {
            document.getElementById('confirmModal').style.display = 'none';
        };
        return; // Para a execução aqui até o usuário clicar em algo
    }

    // Se for produto NOVO, envia direto
    await executarEnvioDados();
}

// Criamos essa função separada para não repetir código
async function executarEnvioDados() {
    const idOriginal = document.getElementById('editIndex').value;
    const nome = document.getElementById('inpName').value;
    const aliases = document.getElementById('inpAliases').value;
    const qty = document.getElementById('inpQty').value;

    const produto = {
        nome_produto: nome,
        item_id: idOriginal || nome.toUpperCase().replace(/\s+/g, '-'),
        localizacao: aliases,
        estoque_atual: Number(qty)
    };

    try {
        const url = idOriginal ? `${API_URL}/edit/${idOriginal}` : `${API_URL}/add`;
        const method = idOriginal ? 'PUT' : 'POST';

        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(produto)
        });

        const resposta = await res.json();
        if (res.ok && resposta.success) {
            showToast('Operação realizada com sucesso!', 'success');
            closeModal();
            carregarProdutos();
        }
    } catch (e) {
        showToast('Erro ao processar dados.', 'error');
    }
}

// --- 4. RENDERIZAÇÃO E UTILITÁRIOS ---

function render() {
    const tbody = document.getElementById('tbody');
    const termo = document.getElementById('search').value.toLowerCase();
    const filtroStatus = document.getElementById('filterOrder').value;

    tbody.innerHTML = '';

    // 1. Filtragem por texto e SKU
    let filtrados = listaProdutos.filter(p =>
        p.nome_produto.toLowerCase().includes(termo) ||
        p.item_id.toLowerCase().includes(termo) ||
        (p.localizacao || "").toLowerCase().includes(termo)
    );

    // 2. Filtro de Visão (Isolamento)
    if (filtroStatus === 'esgotados') {
        filtrados = filtrados.filter(p => p.estoque_atual <= 0);
    } else if (filtroStatus === 'repor') {
        filtrados = filtrados.filter(p => p.estoque_atual > 0 && p.estoque_atual < 6);
    }

    // 3. Lógica de Ordenação
    if (filtroStatus === 'nome') {
        filtrados.sort((a, b) => a.nome_produto.localeCompare(b.nome_produto));
    } else if (filtroStatus === 'maior_estoque') {
        filtrados.sort((a, b) => b.estoque_atual - a.estoque_atual);
    } else if (filtroStatus === 'estoque_baixo') {
        filtrados.sort((a, b) => a.estoque_atual - b.estoque_atual);
    } else if (filtroStatus === 'recentes') {
        filtrados.sort((a, b) => {
            // b - a garante que o mais novo (data maior) fique no topo
            return new Date(b.updatedAt) - new Date(a.updatedAt);
        });
    }


    // 4. Construção da Tabela
    filtrados.forEach(p => {
        const tr = document.createElement('tr');
        let statusColor = p.estoque_atual <= 0 ? "#ef4444" : (p.estoque_atual < 6 ? "#f59e0b" : "#10b981");
        let statusText = p.estoque_atual <= 0 ? "ESGOTADO" : (p.estoque_atual < 6 ? "REPOR" : "OK");

        tr.innerHTML = `
            <td><strong>${p.nome_produto}</strong><br><small>${p.item_id}</small></td>
            <td style="text-align:center; font-weight:bold; font-size:1.1em;">${p.estoque_atual}</td>
            <td><span style="background:${statusColor}; color:white; padding:3px 8px; border-radius:4px; font-size:0.8em;">${statusText}</span></td>
            <td style="text-align:center; white-space: nowrap;">
                <button onclick="preencherModal('${p.item_id}')" class="action-btn" title="Editar">✏️</button>
                <button onclick="deleteProduct('${p.item_id}')" class="action-btn" style="background:#fee2e2; color:#ef4444; border:none; margin-left:5px;" title="Apagar">🗑️</button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    if (typeof atualizarAlertasEstoque === "function") atualizarAlertasEstoque();
}

function render() {
    const tbody = document.getElementById('tbody');
    const termo = document.getElementById('search').value.toLowerCase();
    const filtroStatus = document.getElementById('filterOrder').value;

    tbody.innerHTML = '';

    let filtrados = listaProdutos.filter(p =>
        p.nome_produto.toLowerCase().includes(termo) ||
        p.item_id.toLowerCase().includes(termo) ||
        (p.localizacao || "").toLowerCase().includes(termo)
    );

    if (filtroStatus === 'esgotados') {
        filtrados = filtrados.filter(p => p.estoque_atual <= 0);
    } else if (filtroStatus === 'repor') {
        filtrados = filtrados.filter(p => p.estoque_atual > 0 && p.estoque_atual < 6);
    }

    // Ordenação (mantendo a lógica anterior)
    if (filtroStatus === 'nome') {
        filtrados.sort((a, b) => a.nome_produto.localeCompare(b.nome_produto));
    } else if (filtroStatus === 'maior_estoque') {
        filtrados.sort((a, b) => b.estoque_atual - a.estoque_atual);
    }

    filtrados.forEach(p => {
        const tr = document.createElement('tr');

        // --- RECUPERANDO AS CORES DE FUNDO DA LINHA ---
        if (p.estoque_atual <= 0) {
            tr.style.backgroundColor = "#ff8888"; // Vermelho bem clarinho para esgotado
        } else if (p.estoque_atual < 6) {
            tr.style.backgroundColor = "#fffbeb"; // Amarelo clarinho para repor
        }

        let statusColor = p.estoque_atual <= 0 ? "#ef4444" : (p.estoque_atual < 6 ? "#f59e0b" : "#10b981");
        let statusText = p.estoque_atual <= 0 ? "ESGOTADO" : (p.estoque_atual < 6 ? "REPOR" : "OK");

        tr.innerHTML = `
            <td><strong>${p.nome_produto}</strong><br><small>${p.item_id}</small></td>
            <td style="text-align:center; font-weight:bold; font-size:1.1em;">${p.estoque_atual}</td>
            <td><span style="background:${statusColor}; color:white; padding:3px 8px; border-radius:4px; font-size:0.8em;">${statusText}</span></td>
            <td style="text-align:center; white-space: nowrap;">
                <button onclick="preencherModal('${p.item_id}')" class="action-btn" title="Editar">✏️</button>
                <button onclick="deleteProduct('${p.item_id}')" class="action-btn" style="background:#fee2e2; color:#ef4444; border:none; margin-left:5px;" title="Apagar">🗑️</button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    if (typeof atualizarAlertasEstoque === "function") atualizarAlertasEstoque();
}


function closeModal() {
    document.getElementById('modal').style.display = 'none';
}

function showToast(msg, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const div = document.createElement('div');
    div.className = 'toast';
    div.innerHTML = `<strong>${type.toUpperCase()}</strong> <span>${msg}</span>`;
    container.appendChild(div);
    setTimeout(() => div.remove(), 3000);

}

// Esta função sincroniza tudo o que está no banco com a tela
window.sincronizarDados = async function () {
    console.log("🔍 1. Buscando dados no servidor...");
    try {
        const response = await fetch('/api/vendas');

        if (!response.ok) {
            console.error("❌ Erro na rota /api/vendas. Status:", response.status);
            return;
        }

        const dadosAtualizados = await response.json();

        // SÓ ATUALIZA SE VIEREM DADOS REAIS
        if (Array.isArray(dadosAtualizados) && dadosAtualizados.length > 0) {
            window.vendasHistorico = dadosAtualizados;
            console.log("✅ 2. Dados sincronizados! Total:", window.vendasHistorico.length);

            // Chama as atualizações visuais
            if (typeof renderizarTop10 === 'function') renderizarTop10();
            if (typeof atualizarGraficos === 'function') atualizarGraficos();
        } else {
            console.warn("⚠️ O servidor retornou uma lista vazia.");
        }

    } catch (err) {
        console.error("❌ Erro ao sincronizar dados:", err);
    }
}

async function processPDF(input) {
    const files = input.files;
    if (!files.length) return;

    const seletor = document.getElementById('dataLancamento');
    const dataEscolhida = seletor && seletor.value ? seletor.value : new Date().toISOString().split('T')[0];

    let totalItensAbatidos = 0;
    let itensNaoEncontrados = [];
    const log = document.getElementById('log');

    console.log('📄 Iniciando processamento de PDF...');

    for (const file of files) {
        const reader = new FileReader();
        reader.onload = async function () {
            const typedarray = new Uint8Array(this.result);
            try {
                const pdf = await pdfjsLib.getDocument(typedarray).promise;

                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const content = await page.getTextContent();

                    let rows = {};
                    let rowKeys = [];
                    content.items.forEach(item => {
                        let y = item.transform[5];
                        let foundKey = rowKeys.find(key => Math.abs(key - y) < 5);
                        if (foundKey !== undefined) rows[foundKey].push(item.str);
                        else { rows[y] = [item.str]; rowKeys.push(y); }
                    });

                    rowKeys.sort((a, b) => b - a);

                    for (let y of rowKeys) {
                        let lineText = rows[y].join(' ');
                        let match = lineText.match(/(.*?)\s+(?:x|X|×|☑|v)\s*(\d+)\s*$/);

                        if (match) {
                            let skuExtraido = match[1].trim();
                            let qtdVenda = parseInt(match[2]);

                            const encontrado = await identificarEBaixarEstoque(skuExtraido, qtdVenda, file.name, dataEscolhida);

                            if (encontrado) {
                                totalItensAbatidos += qtdVenda;
                            } else {
                                let erroExistente = itensNaoEncontrados.find(e => e.sku === skuExtraido);
                                if (erroExistente) {
                                    erroExistente.qtd += qtdVenda;
                                } else {
                                    itensNaoEncontrados.push({
                                        sku: skuExtraido,
                                        qtd: qtdVenda
                                    });
                                }
                            }
                        } // Fim if match
                    } // Fim for rowKeys
                } // Fim for numPages

                // ✅ PERSISTÊNCIA NO FIREBASE (Dentro do onload)
                if (itensNaoEncontrados.length > 0) {
                    for (const item of itensNaoEncontrados) {
                        const skuKey = item.sku.trim().toUpperCase().replace(/[.#$[\]]/g, '_');
                        await firebase.database().ref('skus_nao_encontrados/' + skuKey).set({
                            sku: item.sku.trim().toUpperCase(),
                            quantidade: item.qtd,
                            dataDeteccao: new Date().toLocaleString('pt-BR'),
                            arquivo: file.name
                        });
                    }
                }

                // ✅ ATUALIZAÇÃO DA TELA
                if (typeof carregarProdutos === 'function') carregarProdutos();
                if (totalItensAbatidos > 0) {
                    showToast(`✅ Sucesso: ${totalItensAbatidos} itens processados.`, 'success');
                    if (typeof sincronizarDados === 'function') sincronizarDados();
                }

            } catch (err) {
                console.error("❌ Erro no PDF:", err);
                showToast("Erro ao processar arquivo.", "error");
            }
        }; // Fim reader.onload
        reader.readAsArrayBuffer(file);
    } // Fim for files
    input.value = ""; // Limpa o seletor de arquivos
}





/*function verificarFirebaseReady() {
    return new Promise((resolve, reject) => {
        if (typeof firebase === 'undefined') {
            reject(new Error('Firebase não está carregado'));
            return;
        }
 
        const maxTentativas = 50; // 5 segundos (50 x 100ms)
        let tentativas = 0;
 
        const intervalo = setInterval(() => {
            tentativas++;
            
            if (firebase.database) {
                clearInterval(intervalo);
                resolve(true);
            } else if (tentativas >= maxTentativas) {
                clearInterval(intervalo);
                reject(new Error('Timeout: Firebase não inicializou'));
            }
        }, 100);
    });
}*/



let ultimasFalhasDetectadas = []; // Variável global para consulta
// Note que agora incluí o terceiro parâmetro: dataEscolhida

async function executarBaixaPorTexto(texto, nomeArquivo) {
    let baixasRealizadas = 0;
    const log = document.getElementById('log');

    // Normalização "Ninja": remove lixo e padroniza 0/O e 1/I
    const normalizar = (t) => t.toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .replace(/O/g, '0')
        .replace(/I/g, '1')
        .replace(/L/g, '1');

    const dnaPDF = normalizar(texto);

    for (const produto of listaProdutos) {
        if (!produto.item_id) continue;

        const skuOriginal = produto.item_id.toString();
        const skuDNA = normalizar(skuOriginal);

        // BUSCA EXATA (Para evitar os erros do PDF 8)
        if (dnaPDF.includes(skuDNA)) {
            baixasRealizadas++;
            const novaQtd = Number(produto.estoque_atual) - 1;
            await atualizarEstoqueBackend(produto.item_id, novaQtd);

            if (log) log.innerText = `> [${nomeArquivo}] Baixa: ${produto.nome_produto} (-1)\n` + log.innerText;
        }
    }

    console.log(`✅ TOTAL FINAL: ${baixasRealizadas}`);
    if (baixasRealizadas > 0) {
        showToast(`${baixasRealizadas} itens processados!`, 'success');
        carregarProdutos();
    }
}

function atualizarAlertasEstoque() {
    const shortageList = document.getElementById('shortageList');
    if (!shortageList) return;

    // Filtra produtos com estoque menor que 6
    const criticos = listaProdutos.filter(p => p.estoque_atual < 6);

    shortageList.innerHTML = "";

    if (criticos.length > 0) {
        criticos.forEach(p => {
            const li = document.createElement('li');
            // --- ESTILO DE CLIQUE ---
            li.style.cursor = "pointer";
            li.style.transition = "background 0.2s";
            li.style.padding = "8px";
            li.style.borderBottom = "1px solid #fecaca";

            // Efeito visual ao passar o mouse
            li.onmouseover = () => li.style.background = "#fee2e2";
            li.onmouseout = () => li.style.background = "transparent";

            // --- AÇÃO DE CLIQUE: Chama a função que já existe para abrir o modal ---
            li.onclick = () => preencherModal(p.item_id);

            const icone = p.estoque_atual <= 0 ? "🔴" : "⚠️";
            const corTexto = p.estoque_atual <= 0 ? "#b91c1c" : "#d97706";

            li.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; pointer-events: none;">
                    <strong style="color: ${corTexto}">${icone} ${p.nome_produto}</strong>
                    <span style="font-weight: bold;">${p.estoque_atual} un</span>
                </div>
                <small style="color: #666; font-size: 0.85em; pointer-events: none;">SKU: ${p.item_id} (Clique para editar)</small>
            `;
            shortageList.appendChild(li);
        });
    } else {
        shortageList.innerHTML = '<li style="color:#16a34a; font-style:italic;">✅ Nenhum item em falta</li>';
    }

    // No final do try do registrarVendaNoFirebase:
    if (typeof carregarHistoricoVendas === 'function') {
        carregarHistoricoVendas();
    }
}

async function registrarVendaNoFirebase(nomeProduto, qtd, dataManual) {
    if (typeof firebase === 'undefined' || !firebase.apps.length) return;

    const db = firebase.database();
    const dataFinal = dataManual || new Date().toISOString().split('T')[0];

    try {
        // 1. Registra o item individual
        await db.ref(`estoque_v20/historico/${dataFinal}/items`).push({
            name: nomeProduto,
            qty: Number(qtd),
            hora: new Date().toLocaleTimeString('pt-BR')
        });

        // 2. Atualiza o TOTAL do dia (Essencial para o gráfico de Saídas)
        await db.ref(`estoque_v20/historico/${dataFinal}/total`).transaction(current => (current || 0) + Number(qtd));

        // 3. Atualiza o RANKING (Essencial para o Top 5)
        // Remove caracteres que o Firebase não aceita em chaves (.)
        const nomeChave = nomeProduto.replace(/[.#$\[\]]/g, "_");
        await db.ref(`estoque_v20/historico/${dataFinal}/ranking/${nomeChave}`).transaction(current => (current || 0) + Number(qtd));

        console.log(`✅ Analytics: ${nomeProduto} registrado.`);
    } catch (e) {
        console.error("Erro Firebase:", e);
    }
}


// --- PROCESSAMENTO DE PDF ATUALIZADO (Baixa com Kits) ---

async function processPDF(input) {
    document.getElementById('errorList').innerHTML = ""; // Limpa a lista visual antes de começar
    const files = input.files;
    if (!files.length) return;

    // 1. CAPTURA A DATA DO SELETOR
    const seletor = document.getElementById('dataLancamento');
    const dataEscolhida = seletor && seletor.value ? seletor.value : new Date().toISOString().split('T')[0];

    let totalItensAbatidos = 0;
    let itensNaoEncontrados = []; // ✅ ADICIONADO: Criando a lista de erros
    const log = document.getElementById('log');

    for (const file of files) {
        const reader = new FileReader();
        reader.onload = async function () {
            const typedarray = new Uint8Array(this.result);
            try {
                const pdf = await pdfjsLib.getDocument(typedarray).promise;

                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const content = await page.getTextContent();

                    let rows = {};
                    let rowKeys = [];
                    content.items.forEach(item => {
                        let y = item.transform[5];
                        let foundKey = rowKeys.find(key => Math.abs(key - y) < 5);
                        if (foundKey !== undefined) rows[foundKey].push(item.str);
                        else { rows[y] = [item.str]; rowKeys.push(y); }
                    });

                    rowKeys.sort((a, b) => b - a);

                    for (let y of rowKeys) {
                        let lineText = rows[y].join(' ');
                        let match = lineText.match(/(.*?)\s+(?:x|X|×|☑|v)\s*(\d+)\s*$/);

                        if (match) {
                            let skuExtraido = match[1].trim();
                            let qtdVenda = parseInt(match[2]);

                            // Tentamos baixar o estoque
                            const encontrado = await identificarEBaixarEstoque(skuExtraido, qtdVenda, file.name, dataEscolhida);

                            if (encontrado) {
                                totalItensAbatidos += qtdVenda;
                            } else {
                                // Se NÃO achou, vai para a lista lateral
                                itensNaoEncontrados.push({
                                    sku: skuExtraido,
                                    arquivo: file.name,
                                    qtd: qtdVenda
                                });
                            }
                        }
                    }
                }

                // ✅ FINALIZAÇÃO: Atualiza a tela e a lista de erros
                carregarProdutos();
                renderErrorList(itensNaoEncontrados); // Chama a função que desenha na lateral

                // --- BLOCO DE PERSISTÊNCIA NO FIREBASE ---
                if (itensNaoEncontrados.length > 0) {
                    console.log(`⚠️ Processando ${itensNaoEncontrados.length} SKUs para o Firebase...`);

                    for (const item of itensNaoEncontrados) {
                        const skuLimpo = item.sku.trim().toUpperCase();
                        const skuKey = skuLimpo.replace(/[.#$[\]]/g, '_');

                        try {
                            // Usamos await para garantir que ele grave antes de seguir
                            await firebase.database().ref('skus_nao_encontrados/' + skuKey).set({
                                sku: skuLimpo,
                                quantidade: item.qtd || 1,
                                dataDeteccao: new Date().toLocaleString('pt-BR'),
                                arquivo: item.arquivo,
                                status: 'pendente'
                            });
                            console.log(`✅ SKU ${skuLimpo} salvo no Firebase.`);
                        } catch (fErr) {
                            console.error("Erro ao gravar SKU no Firebase:", fErr);
                        }
                    }
                }
                // ------------------------------------------

                if (totalItensAbatidos > 0) {
                    showToast(`Sucesso: ${totalItensAbatidos} itens processados.`, 'success');
                    gerarResumoFinalLog(totalItensAbatidos);

                    if (typeof db !== 'undefined') {
                        db.ref('estoque_v20/last_update').set(Date.now());
                    }
                }

            } catch (err) {
                console.error("Erro no PDF:", err);
            }
        };
        reader.readAsArrayBuffer(file);
    }
    input.value = "";
}

// --- IDENTIFICAÇÃO INTELIGENTE (Resolve SKUs não encontrados) ---

async function identificarEBaixarEstoque(skuRaw, qtd, nomeArquivo, dataManual) {
    const log = document.getElementById('log');

    // Função para limpar SKU: Remove tudo que não é letra ou número
    const normalizar = (t) => t.toUpperCase()
        .replace(/[^A-Z0-9]/g, '') // Remove traços, espaços, +MIC, etc.
        .replace(/O/g, '0')
        .replace(/I/g, '1');

    const skuBusca = normalizar(skuRaw);

    // BUSCA FLEXÍVEL
    const produto = listaProdutos.find(p => {
        const idBase = normalizar(p.item_id || "");
        const localizacao = normalizar(p.localizacao || "");

        // Verifica se o SKU do PDF bate com o ID ou se está nos Aliases (localizacao)
        return idBase === skuBusca ||
            localizacao.includes(skuBusca) ||
            skuBusca.includes(idBase);
    });
    if (produto) {
        const novaQtd = Number(produto.estoque_atual) - qtd;

        // 1. Atualiza seu Banco de Dados principal (Estoque)
        await atualizarEstoqueBackend(produto.item_id, novaQtd);

        // 🟢 ADICIONE ESTA LINHA AQUI: Registra na tabela de Vendas para o Analytics
        // Usamos o 'produto.item_id' (o ID oficial do banco) para evitar o erro do traço
        await registrarVendaNoMysql(produto.item_id, qtd, dataManual);

        // 2. Atualiza o Firebase (Analytics/Top 10)
        await registrarVendaNoFirebase(produto.nome_produto, qtd, dataManual);

        produto.estoque_atual = novaQtd;
        return true;
    } else {
        console.warn(`SKU REALMENTE NÃO ENCONTRADO: ${skuRaw}`);
        return false; // NÃO ACHOU! (Vai para a lista de erros)
    }
}


async function registrarVendaNoMysql(sku, quantidade, dataVenda) {
    try {
        // Faz a chamada para o seu servidor Node.js
        const response = await fetch('/api/vendas', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                item_id: sku,           // Ex: "D-3142"
                quantidade: quantidade, // Ex: 7
                data_venda: dataVenda   // Data do seletor
            })
        });

        const resultado = await response.json();

        if (response.ok) {
            console.log(`✅ Analytics: Venda de ${sku} registrada no MySQL.`);
        } else {
            console.error(`❌ Erro Analytics:`, resultado.error);
        }
    } catch (err) {
        console.error("❌ Erro de conexão ao registrar no MySQL:", err);
    }
}

// --- FUNÇÃO PARA RENDERIZAR OS ITENS NÃO ENCONTRADOS NA SIDEBAR ---
function renderErrorList(items) {
    const list = document.getElementById('errorList');
    if (!list) return;

    if (items.length === 0) {
        list.innerHTML = '<li style="color:#166534; font-style:italic;">✅ Tudo identificado!</li>';
        return;
    }

    list.innerHTML = items.map(err => `
        <li style="border-bottom: 1px solid #fecaca; padding: 8px 0; display: flex; justify-content: space-between; align-items: center;">
            <span style="color:#b91c1c; font-weight: bold; font-family: monospace;">SKU não encontrado: ${err.sku}</span>
            <button onclick="copiarTexto('${err.sku}')" style="cursor:pointer; background:#fff1f2; border:1px solid #fca5a5; color:#991b1b; border-radius:4px; padding:2px 8px; font-size:10px;">COPIAR</button>
        </li>
    `).join('');
}


// --- FUNÇÃO AUXILIAR PARA COPIAR O SKU ---
function copiarSKU(texto) {
    navigator.clipboard.writeText(texto).then(() => {
        showToast(`SKU "${texto}" copiado!`, "info");
    }).catch(err => {
        console.error('Erro ao copiar:', err);
    });
}


// Função para copiar o SKU para a área de transferência
function copiarTexto(texto) {
    if (!texto) return;

    // Tenta usar a API moderna de clipboard
    navigator.clipboard.writeText(texto).then(() => {
        showToast(`SKU "${texto}" copiado!`, "info");
    }).catch(err => {
        // Fallback para navegadores antigos ou sem permissão
        const input = document.createElement('input');
        input.value = texto;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        showToast(`SKU "${texto}" copiado!`, "info");
    });
}

// --- CSS EXTRA PARA A LISTA (Opcional, adicione no seu style.css ou tag <style>) ---
/* #errorList {
    max-height: 300px;
    overflow-y: auto;
    padding-right: 5px;
}
#errorList::-webkit-scrollbar { width: 4px; }
#errorList::-webkit-scrollbar-thumb { background: #fca5a5; border-radius: 10px; }
*/
function ordenarProdutos(criterio) {
    if (criterio === 'nome') {
        listaProdutos.sort((a, b) => a.nome_produto.localeCompare(b.nome_produto));
    } else if (criterio === 'nome_desc') {
        listaProdutos.sort((a, b) => b.nome_produto.localeCompare(a.nome_produto));
    }
    else if (criterio === 'esgotados') {
        // Coloca quem tem zero ou menos no topo
        listaProdutos.sort((a, b) => a.estoque_atual - b.estoque_atual);
    } else if (criterio === 'repor') {
        // Coloca quem está entre 1 e 5 no topo
        listaProdutos.sort((a, b) => {
            const aRepor = (a.estoque_atual > 0 && a.estoque_atual < 6) ? 0 : 1;
            const bRepor = (b.estoque_atual > 0 && b.estoque_atual < 6) ? 0 : 1;
            return aRepor - bRepor;
        });
    } else if (criterio === 'estoque_baixo') {
        listaProdutos.sort((a, b) => a.estoque_atual - b.estoque_atual);
    } else if (criterio === 'maior_estoque') {
        listaProdutos.sort((a, b) => b.estoque_atual - a.estoque_atual);
    } else if (criterio === 'mais_vendidos') {
        listaProdutos.sort((a, b) => (b.vendas_qtd || 0) - (a.vendas_qtd || 0));
    } else if (criterio === 'recentes') {
        listaProdutos.sort((a, b) => {
            // Converte para string e remove espaços, depois compara
            let valA = String(a.item_id || "").trim();
            let valB = String(b.item_id || "").trim();

            // Usa a lógica natural (reconhece números dentro da string)
            return valB.localeCompare(valA, undefined, { numeric: true, sensitivity: 'base' });
        });
    }

    render();
}

// TORNA AS FUNÇÕES DISPONÍVEIS PARA O HTML (Escopo Global)

window.preencherModal = function (id) {
    console.log("Abrindo edição para o SKU:", id);

    // Procura o produto na sua lista global
    const p = listaProdutos.find(prod => prod.item_id === id);

    if (p) {
        // Abre o modal
        const modal = document.getElementById('modal');
        if (modal) modal.style.display = 'flex';

        // Preenche os campos (Certifique-se que os IDs batem com seu HTML)
        if (document.getElementById('editIndex')) document.getElementById('editIndex').value = p.item_id;
        if (document.getElementById('inpName')) document.getElementById('inpName').value = p.nome_produto;
        if (document.getElementById('inpAliases')) document.getElementById('inpAliases').value = p.localizacao || "";
        if (document.getElementById('inpQty')) document.getElementById('inpQty').value = p.estoque_atual;

        if (document.getElementById('modalTitle')) document.getElementById('modalTitle').innerText = "Editar Produto";
    } else {
        console.error("Erro: Produto não encontrado na lista.");
    }
};

window.deleteProduct = async function (id) {
    if (!confirm(`⚠️ Tem certeza que deseja excluir o produto ${id}?`)) return;

    try {
        // Ajuste a URL para a sua rota de delete correta
        const res = await fetch(`${API_URL}/delete/${id}`, { method: 'DELETE' });

        if (res.ok) {
            alert('Produto removido com sucesso!');
            // Chama a função que recarrega os dados do banco
            if (typeof carregarProdutos === "function") {
                carregarProdutos();
            } else {
                location.reload(); // Recarrega a página se não tiver a função
            }
        } else {
            alert('Erro ao excluir o produto do banco de dados.');
        }
    } catch (error) {
        console.error("Erro na requisição de delete:", error);
        alert('Erro de conexão ao tentar excluir.');
    }
};



function iniciarMonitoramentoErrosPersistentes() {
    // ADICIONE ESTA LINHA AQUI: Ela garante que o 'db' exista quando a função rodar
    const db = firebase.database();

    const errorListUl = document.getElementById('errorList');
    if (!errorListUl) return;

    db.ref('skus_nao_encontrados').on('value', (snapshot) => {
        errorListUl.innerHTML = '';
        const dados = snapshot.val();

        if (!dados) {
            errorListUl.innerHTML = '<li style="color:#666; font-style:italic;">Nenhum SKU pendente.</li>';
            return;
        }

        Object.keys(dados).forEach(id => {
            const item = dados[id];
            const li = document.createElement('li');
            li.style = "display: flex; justify-content: space-between; padding: 8px; border-bottom: 1px solid #eee; align-items: center; background: #fff5f5; margin-bottom: 4px; border-radius: 4px;";

            li.innerHTML = `
                <div>
                    <strong style="color: #c00;">⚠️ ${item.sku}</strong>
                    <br><small style="font-size: 0.75em; color: #888;">${item.data_detectada || 'Pendente'}</small>
                </div>
                <button onclick="removerErroFirebase('${id}')" style="border: none; background: #ff4d4d; color: white; border-radius: 3px; cursor: pointer; padding: 2px 8px;">✕</button>
            `;
            errorListUl.appendChild(li);
        });
    });
}


/*document.addEventListener('DOMContentLoaded', async function () {
    console.log('🚀 Iniciando sistema...');

    try {
        // Aguardar Firebase ficar pronto
        await verificarFirebaseReady();
        console.log('✅ Firebase inicializado');

        // Iniciar monitoramento de SKUs não encontrados
        if (typeof monitorarErrosFirebase === 'function') {
            monitorarErrosFirebase();
            console.log('👀 Monitoramento de erros ativado');
        }

        // Outras inicializações...
        if (typeof render === 'function') {
            render();
        }

    } catch (error) {
        console.error('❌ Erro na inicialização:', error);
        showToast('Erro ao inicializar o sistema', 'error');
    }
});
*/


// ╔═══════════════════════════════════════════════════════════════════════════╗
// ║  FUNÇÃO AUXILIAR: Monitorar SKUs não encontrados                          ║
// ║  ADICIONE esta função ao seu app.js se ainda não tiver                    ║
// ╚═══════════════════════════════════════════════════════════════════════════╝

console.log('👀 Iniciando monitoramento de SKUs não encontrados...');

// Verificar se Firebase está disponível
if (typeof firebase === 'undefined' || !firebase.database) {
    console.error('❌ Firebase não disponível para monitoramento');

}

const ref = firebase.database().ref('skus_nao_encontrados');

ref.on('value', (snapshot) => {
    const errorList = document.getElementById('errorList');
    const btnLimparTodos = document.getElementById('btnLimparTodos');
    const countSpan = document.getElementById('countNaoEncontrados');

    if (!errorList) {
        console.warn('⚠️ Elemento errorList não encontrado');
        return;
    }

    const dados = snapshot.val();

    if (!dados || Object.keys(dados).length === 0) {
        // Nenhum SKU não encontrado
        errorList.innerHTML = `
                <li style="color: #10b981; font-style: italic; padding: 10px; text-align: center;">
                    <span class="material-icons" style="font-size: 16px; vertical-align: middle;">check_circle</span>
                    Todos os SKUs estão cadastrados!
                </li>
            `;
        if (btnLimparTodos) btnLimparTodos.style.display = 'none';
        if (countSpan) countSpan.textContent = '';
        return;
    }

    // Limpar lista atual
    errorList.innerHTML = '';

    // Obter o template
    const template = document.getElementById('templateNaoEncontrado');
    if (!template) {
        let count = 0;
        Object.entries(dados).forEach(([key, skuData]) => {
            if (!skuData.resolvido) {
                count++;
                const li = document.createElement('li');
                li.style.cssText = 'background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 10px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center;';

                li.innerHTML = `
                    <div>
                        <strong style="color: #991b1b; font-size: 1.1em;">${skuData.sku}</strong><br>
                        <span style="font-size: 0.85em; color: #666; font-weight: bold;">
                            Qtd: ${skuData.quantidade}
                        </span>
                    </div>
                    <div style="display: flex; gap: 5px;">
                        <button onclick="navigator.clipboard.writeText('${skuData.sku}').then(() => showToast('Copiado!', 'success'))" style="background: #6366f1; color: white; border: none; border-radius: 4px; padding: 5px 10px; cursor: pointer; font-size: 0.75em; font-weight: bold;">
                            Copiar
                        </button>
                        <button onclick="firebase.database().ref('skus_nao_encontrados/${key}').remove()" style="background: #ef4444; color: white; border: none; border-radius: 4px; padding: 5px 10px; cursor: pointer; font-size: 0.75em; font-weight: bold;">
                            ✕
                        </button>
                    </div>
                `;
                errorList.appendChild(li);
            }
        });
        if (countSpan) countSpan.textContent = `${count} ${count === 1 ? 'item' : 'itens'}`;
        if (btnLimparTodos) btnLimparTodos.style.display = count > 0 ? 'block' : 'none';
        return;
    }

    let count = 0;

    // Ordenar por data de detecção (mais recente primeiro)
    const skusArray = Object.entries(dados)
        .filter(([key, value]) => !value.resolvido) // Apenas pendentes
        .sort((a, b) => new Date(b[1].dataDeteccao) - new Date(a[1].dataDeteccao));

    skusArray.forEach(([key, skuData]) => {
        count++;

        // Clonar o template
        const clone = template.content.cloneNode(true);
        const li = clone.querySelector('.sku-nao-encontrado');

        // Adicionar data-key para referência
        li.setAttribute('data-sku-key', key);
        li.setAttribute('data-sku-codigo', skuData.sku);

        // Preencher informações
        const codigoEl = clone.querySelector('.sku-codigo');
        const infoEl = clone.querySelector('.sku-info');

        codigoEl.textContent = `🔍 ${skuData.sku}`;

        const dataFormatada = new Date(skuData.dataDeteccao).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        infoEl.innerHTML = `
                Detectado em: ${dataFormatada}<br>
                Quantidade: <strong>${skuData.quantidade}</strong> | 
                Data Lançamento: <strong>${skuData.dataLancamento || 'N/A'}</strong>
            `;

        errorList.appendChild(clone);
    });

    // Atualizar contador e botão
    if (countSpan) countSpan.textContent = `${count} ${count === 1 ? 'item' : 'itens'}`;
    if (btnLimparTodos) btnLimparTodos.style.display = count > 0 ? 'block' : 'none';

    console.log(`✅ Lista atualizada: ${count} SKUs não encontrados`);
}, (error) => {
    console.error('❌ Erro no monitoramento Firebase:', error);
});


