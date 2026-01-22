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
    const nome = document.getElementById('inpName').value;
    const aliases = document.getElementById('inpAliases').value;
    const qty = document.getElementById('inpQty').value;

    const produto = {
        nome_produto: nome,
        localizacao: aliases, // Seus aliases ficam aqui
        estoque_atual: Number(qty)
    };

    try {
        const res = await fetch(`${API_URL}/add`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(produto)
        });

        if (res.ok) {
            showToast('Produto salvo!', 'success');
            closeModal();

            // --- O PONTO CHAVE É AQUI ---
            // Recarrega a lista do servidor para que o executarBaixaPorTexto 
            // passe a reconhecer esse novo SKU imediatamente.
            await carregarProdutos();
            render();
        }
    } catch (e) {
        showToast('Erro ao salvar produto.', 'error');
    }
}

// --- 4. RENDERIZAÇÃO E UTILITÁRIOS ---

function render() {
    const tbody = document.getElementById('tbody');
    const termo = document.getElementById('search') ? document.getElementById('search').value.toLowerCase() : '';

    tbody.innerHTML = '';

    const filtrados = listaProdutos.filter(p => {
        const nome = p.nome_produto ? p.nome_produto.toLowerCase() : '';
        const sku = p.item_id ? p.item_id.toLowerCase() : '';
        const local = p.localizacao ? p.localizacao.toLowerCase() : '';
        return nome.includes(termo) || sku.includes(termo) || local.includes(termo);
    });

    if (filtrados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Nenhum produto encontrado.</td></tr>';
        return;
    }

    filtrados.forEach((p) => {
        const tr = document.createElement('tr');

        let statusHtml = "";
        let tooltip = "";

        // --- LÓGICA DE STATUS, CORES E TOOLTIP ---
        if (p.estoque_atual <= 0) {
            tooltip = "O produto acabou! Recomenda-se pausar o anúncio ou repor imediatamente.";
            statusHtml = `<span class="tag-low" title="${tooltip}" style="background-color: #b91c1c; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold; cursor: help;">ESGOTADO</span>`;
            tr.style.backgroundColor = "#fee2e2";
        } else if (p.estoque_atual < 6) {
            tooltip = "Estoque de segurança atingido. Providencie a compra de novas unidades.";
            statusHtml = `<span class="tag-low" title="${tooltip}" style="background-color: #f59e0b; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold; cursor: help;">REPOR</span>`;
            tr.style.backgroundColor = "#fff7ed";
        } else {
            tooltip = "O nível de estoque está adequado.";
            statusHtml = `<span class="tag-ok" title="${tooltip}" style="background-color: #16a34a; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold; cursor: help;">OK</span>`;
        }

        tr.innerHTML = `
            <td style="vertical-align: middle;">
        <strong>${p.nome_produto}</strong><br>
        <small style="color:#666">${p.item_id} | ${p.localizacao || ''}</small>
    </td>
    <td style="display:flex; align-items:center; gap:5px; height: 100%; min-height: 50px; justify-content: center; border-bottom: none;">
        <button onclick="alterarQtd('${p.item_id}', -1)" class="btn-mini">-</button>
        <span id="qtd-${p.item_id}" style="font-weight:bold; min-width:30px; text-align:center;">${p.estoque_atual}</span>
        <button onclick="alterarQtd('${p.item_id}', +1)" class="btn-mini">+</button>
    </td>
    
    <td style="vertical-align: middle; padding-left: 30px;">
        <div style="display: flex; justify-content: flex-start; align-items: center;">
            ${statusHtml}
        </div>
    </td>

    <td style="text-align:center; vertical-align: middle;">
        <button onclick="preencherModal(${p.id})" class="action-btn btn-edit">✏️</button>
        <button onclick="deletarProdutoBackend('${p.item_id}')" class="action-btn btn-del">🗑️</button>
    </td>
        `;
        tbody.appendChild(tr);
    });

    atualizarAlertasEstoque();
}
function renderRow(item_id) {
    const p = listaProdutos.find(prod => prod.item_id === item_id);
    const span = document.getElementById(`qtd-${item_id}`);
    if (span && p) span.innerText = p.estoque_atual;
}

function alterarQtd(item_id, delta) {
    const p = listaProdutos.find(prod => prod.item_id === item_id);
    if (p) {
        const novaQtd = p.estoque_atual + delta;
        if (novaQtd < 0) return;
        atualizarEstoqueBackend(item_id, novaQtd);
    }
}

// ... Restante das funções (openModal, closeModal, showToast, preencherModal) mantêm-se iguais
function openModal() {
    document.getElementById('modal').style.display = 'flex';
    document.getElementById('editIndex').value = '';
    document.getElementById('inpName').value = '';
    document.getElementById('inpAliases').value = '';
    document.getElementById('inpQty').value = '';
}

function preencherModal(id) {
    const p = listaProdutos.find(prod => prod.id == id);
    if (p) {
        openModal();
        document.getElementById('editIndex').value = p.id;
        document.getElementById('inpName').value = p.nome_produto;
        document.getElementById('inpAliases').value = p.localizacao;
        document.getElementById('inpQty').value = p.estoque_atual;
    }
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

// --- PROCESSAMENTO DE PDF (Baixa Automática) ---

async function processPDF(input) {
    const files = input.files;
    if (!files.length) return;

    // CAPTURA A DATA AQUI (Antes de começar o processamento)
    const seletor = document.getElementById('dataLancamento');
    const dataEscolhida = seletor && seletor.value ? seletor.value : new Date().toISOString().split('T')[0];

    const log = document.getElementById('log');
    if (log) log.innerText = `> [${dataEscolhida}] Processando ${files.length} arquivo(s)...`;

    for (const file of files) {
        const reader = new FileReader();
        reader.onload = async function () {
            const typedarray = new Uint8Array(this.result);
            try {
                const pdf = await pdfjsLib.getDocument(typedarray).promise;
                let textoExtraido = "";
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const content = await page.getTextContent();
                    textoExtraido += content.items.map(item => item.str).join(" ");
                }

                // PASSAMOS A DATA ESCOLHIDA PARA A PRÓXIMA FUNÇÃO
                await executarBaixaPorTexto(textoExtraido.toUpperCase(), file.name, dataEscolhida);

            } catch (err) {
                console.error("Erro no PDF:", err);
            }
        };
        reader.readAsArrayBuffer(file);
    }
    input.value = "";
}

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

    // Limpa a lista para reconstruir os alertas
    shortageList.innerHTML = "";

    if (criticos.length > 0) {
        criticos.forEach(p => {
            const li = document.createElement('li');
            li.style.marginBottom = "8px";
            li.style.padding = "5px";
            li.style.listStyle = "none";
            li.style.borderBottom = "1px solid #fecaca";

            // 🔴 para 0 ou menos, ⚠️ para 1 a 4
            const icone = p.estoque_atual <= 0 ? "🔴" : "⚠️";
            const corTexto = p.estoque_atual <= 0 ? "#b91c1c" : "#d97706";

            li.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <strong style="color: ${corTexto}">${icone} ${p.nome_produto}</strong>
                    <span style="font-weight: bold;">${p.estoque_atual} un</span>
                </div>
                <small style="color: #666; font-size: 0.85em;">SKU: ${p.item_id}</small>
            `;
            shortageList.appendChild(li);
        });
    } else {
        // Caso não haja nenhum item abaixo de 5
        shortageList.innerHTML = '<li style="color:#16a34a; font-style:italic;">✅ Nenhum item em falta</li>';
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

// --- PROCESSAMENTO DE PDF ATUALIZADO ---

async function processPDF(input) {
    const files = input.files;
    if (!files.length) return;

    // 1. CAPTURA A DATA DO SELETOR (Essencial para o Analytics)
    const seletor = document.getElementById('dataLancamento');
    const dataEscolhida = seletor && seletor.value ? seletor.value : new Date().toISOString().split('T')[0];

    let totalItensAbatidos = 0;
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
                        if(foundKey !== undefined) rows[foundKey].push(item.str);
                        else { rows[y] = [item.str]; rowKeys.push(y); }
                    });

                    rowKeys.sort((a,b) => b - a);
                    
                    for(let y of rowKeys) {
                        let lineText = rows[y].join(' '); 
                        let match = lineText.match(/(.*?)\s+(?:x|X|×|☑|v)\s*(\d+)\s*$/);

                        if(match) {
                            let skuExtraido = match[1].trim(); 
                            let qtdVenda = parseInt(match[2]); 

                            // 2. PASSA A DATA ESCOLHIDA PARA A BAIXA
                            await identificarEBaixarEstoque(skuExtraido, qtdVenda, file.name, dataEscolhida);
                            totalItensAbatidos += qtdVenda;
                        }
                    }
                }
                carregarProdutos();
                showToast(`Sucesso: ${totalItensAbatidos} itens processados.`, 'success');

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
    
    // Normalização robusta
    const normalizar = (t) => t.toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .replace(/O/g, '0')
        .replace(/I/g, '1')
        .replace(/L/g, '1');

    const skuBusca = normalizar(skuRaw);

    // BUSCA MELHORADA: Procura por ID, Localização (Aliases) ou fragmento
    const produto = listaProdutos.find(p => {
        const idFull = normalizar(p.item_id || "");
        const localFull = normalizar(p.localizacao || "");
        const nomeFull = normalizar(p.nome_produto || "");

        // Se o SKU do PDF é "D3204MIC" e seu ID é "D3204", ele deve encontrar.
        return idFull === skuBusca || 
               localFull.includes(skuBusca) || 
               skuBusca.includes(idFull) ||
               (skuBusca.length > 3 && nomeFull.includes(skuBusca));
    });

    if (produto) {
        const novaQtd = Number(produto.estoque_atual) - qtd;
        
        // 1. Atualiza SQL Backend
        await atualizarEstoqueBackend(produto.item_id, novaQtd);
        
        // 2. Atualiza Firebase Analytics (Top 5 e Gráficos)
        await registrarVendaNoFirebase(produto.nome_produto, qtd, dataManual);
        
        produto.estoque_atual = novaQtd;

        if (log) {
            log.innerText = `> [${nomeArquivo}] Baixa: ${produto.nome_produto} (-${qtd})\n` + log.innerText;
        }
    } else {
        console.warn(`⚠️ SKU não encontrado: ${skuRaw}`);
        // Opcional: mostrar no log do rodapé para você saber o que falhou
        if (log) log.innerText = `> ❌ NÃO ENCONTRADO: ${skuRaw}\n` + log.innerText;
    }
}