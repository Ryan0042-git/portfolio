(() => {
  "use strict";
  const config = window.PORTFOLIO;
  const $ = selector => document.querySelector(selector);
  const galeria = $("#galeria");
  const paginas = $("#paginacao");
  const cinema = $("#cinema");
  const tela = $("#tela");
  const filtros = [...document.querySelectorAll("[data-filter]")];
  $("#movimento")?.remove();
  const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)");
  const movel = window.matchMedia("(max-width: 1099px)");
  const servido = ["http:", "https:"].includes(location.protocol);
  let pausado = reduzido.matches;
  let formato = filtros[0]?.dataset.filter || "curtos";
  let filmes = [];
  let indice = 0;
  let destaque = 0;
  let principal = null;
  let anteriorFoco = null;
  const listas = new Map();
  let prepararDepois = 0;
  let apiOk = false;
  let apiIniciada = false;
  const hostYT = "https://www.youtube-nocookie.com";

  // Gera uma pequena textura de ruído uma única vez. O CSS movimenta a textura.
  const ruido = document.createElement("canvas");
  ruido.width = ruido.height = 220;
  const ctx = ruido.getContext("2d");
  if (ctx) {
    const pontos = ctx.createImageData(220, 220);
    for (let i = 0; i < pontos.data.length; i += 4) {
      const v = Math.floor(Math.random() * 256);
      pontos.data[i] = pontos.data[i + 1] = pontos.data[i + 2] = v;
      pontos.data[i + 3] = 255;
    }
    ctx.putImageData(pontos, 0, 0);
    $(".grao").style.backgroundImage = "url(" + ruido.toDataURL() + ")";
  }
  $("#ano").textContent = new Date().getFullYear();

  // Indicador sem trilho. Mantém roda, gestos, teclado e links de âncora nativos.
  function iniciarRolagem() {
    const raiz = document.documentElement;
    const barra = $("#indicador-rolagem");
    if (!barra || !window.ResizeObserver) return;
    let percurso = 0, maximo = 0, arraste = null;
    function posicionar() {
      if (!maximo) return;
      const parte = Math.max(0,Math.min(1,window.scrollY / maximo));
      barra.style.transform = "translateY(" + parte * percurso + "px)";
      barra.setAttribute("aria-valuenow",Math.round(100 * parte));
    }
    function medir() {
      const visivel = raiz.clientHeight;
      const total = raiz.scrollHeight;
      maximo = Math.max(0,total - visivel);
      barra.hidden = !maximo;
      if (!maximo) return;
      const disponivel = visivel - 8;
      const altura = Math.max(32, Math.round(disponivel * visivel / total));
      percurso = disponivel - altura;
      barra.style.height = altura + "px";
      posicionar();
    }
    function rolar(y) {
      window.scrollTo({top:Math.max(0,Math.min(maximo,y)),behavior:"instant"});
    }
    barra.addEventListener("pointerdown", e => {
      if (e.button !== 0 || !e.isPrimary || percurso <= 0) return;
      barra.setPointerCapture(e.pointerId);
      arraste = {id:e.pointerId, inicio:e.clientY, topo:window.scrollY};
    });
    barra.addEventListener("pointermove", e => {
      if (arraste?.id !== e.pointerId || percurso <= 0) return;
      rolar(arraste.topo + (e.clientY - arraste.inicio) * maximo / percurso);
    });
    function soltar(e) {
      if (arraste?.id === e.pointerId) arraste = null;
    }
    for (const evento of ["pointerup","pointercancel","lostpointercapture"]) {
      barra.addEventListener(evento,soltar);
    }
    barra.addEventListener("keydown", e => {
      const y = window.scrollY, pagina = raiz.clientHeight * .9;
      const destinos = {Home:0,End:maximo,ArrowUp:y-48,ArrowDown:y+48,PageUp:y-pagina,PageDown:y+pagina};
      if (!Object.hasOwn(destinos,e.key) || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      rolar(destinos[e.key]);
    });
    raiz.classList.add("com-indicador");
    window.addEventListener("scroll",posicionar,{passive:true});
    window.addEventListener("resize",medir);
    window.addEventListener("pageshow",medir);
    new ResizeObserver(medir).observe(document.body);
    medir();
  }
  iniciarRolagem();

  // O translate individual soma o movimento do mouse ao transform animado de cada luz.
  function acompanharMouse() {
    const luzes = [...document.querySelectorAll(".paisagem .luz")];
    const intensidades = [1, .64, 1.18];
    let quadro = 0, x = 0, y = 0;
    function aplicar() {
      quadro = 0;
      luzes.forEach((luz,i) => {
        const fator = intensidades[i] ?? 1;
        luz.style.translate = (x * fator).toFixed(1) + "px " + (y * fator).toFixed(1) + "px";
      });
    }
    function centralizarLuzes() {
      cancelAnimationFrame(quadro);
      quadro = x = y = 0;
      luzes.forEach(luz => { luz.style.translate = ""; });
    }
    window.addEventListener("pointermove", ev => {
      if (ev.pointerType !== "mouse" || reduzido.matches || document.hidden || cinema.open) return;
      const largura = window.innerWidth, altura = window.innerHeight;
      x = (ev.clientX / largura * 2 - 1) * Math.min(largura * .11, 180);
      y = (ev.clientY / altura * 2 - 1) * Math.min(altura * .14, 155);
      if (!quadro) quadro = requestAnimationFrame(aplicar);
    }, {passive:true});
    document.documentElement.addEventListener("pointerleave", centralizarLuzes);
    window.addEventListener("blur", centralizarLuzes);
    document.addEventListener("visibilitychange", centralizarLuzes);
    reduzido.addEventListener("change", centralizarLuzes);
  }
  acompanharMouse();

  // As missões ficam aqui para facilitar a inclusão de novos objetivos.
  // Use concluir("id") no evento correspondente. Os totais são calculados sozinhos.
  const metas = [
    { id:"curtos", titulo:"Assistir a um Short", xp:30 },
    { id:"longos", titulo:"Assistir a um vídeo longo", xp:50 },
    { id:"clientes", titulo:"Bagunçar os clientes", xp:25 },
    { id:"contato", titulo:"Entrar em contato", xp:20 }
  ];
  const xpMaximo = metas.reduce((soma, meta) => soma + meta.xp, 0);
  const prefixo = "ryan-lima:missoes:v1:";
  const feitas = new Set();
  let avisoPendente = 0, fimDoAviso;

  document.body.insertAdjacentHTML("beforeend", `
    <button type="button" id="abrir-missoes" aria-controls="missoes" aria-expanded="false" aria-haspopup="dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6.3 3.2h11.4V9a5.7 5.7 0 1 1-11.4 0zM6.3 5.5H2.5V7q0 4.6 4.7 4.8m10.5-6.3h3.8V7q0 4.6-4.7 4.8M12 14.7V18m-4.2 3h8.4M9 21l.6-2.5h4.8L15 21"/>
      </svg>
      <span>Missões</span>
    </button>
    <dialog id="missoes" aria-labelledby="titulo-missoes">
      <div class="m-titulo">
        <h2 id="titulo-missoes">Missões</h2>
        <button class="m-fechar" type="button" aria-label="Fechar missões" autofocus>
          <svg aria-hidden="true"><use href="#fechar"/></svg>
        </button>
      </div>
      <div class="m-resumo">
        <span class="m-xp"><span id="xp-atual">0</span><small> / ${xpMaximo} XP</small></span>
        <span id="m-total"></span>
      </div>
      <div class="m-barra" role="progressbar" aria-label="Experiência" aria-valuemin="0" aria-valuemax="${xpMaximo}">
        <div class="m-avanco"></div>
      </div>
      <ul class="m-lista"></ul>
    </dialog>
    <div id="premio" role="status" aria-live="polite" aria-atomic="true" hidden>
      <span></span><strong></strong>
    </div>
  `);
  const botaoMissoes = $("#abrir-missoes");
  const painel = $("#missoes");
  const premio = $("#premio");
  // Saltar para uma seção não dá XP. É preciso interagir com ela.
  const clientes = $(".clientes");
  clientes.addEventListener("perfil-movido", () => concluir("clientes"));
  const email = $("#email-ryan span");
  const copiar = $("#copiar-email");
  const aviso = $(".aviso-copia");
  let tempoAviso;
  document.querySelectorAll(".canais a").forEach(canal => {
    canal.addEventListener("click", () => concluir("contato"));
  });

  if (copiar && email && aviso) {
    copiar.hidden = false;
    copiar.addEventListener("click", async () => {
      concluir("contato");
      clearTimeout(tempoAviso);
      try {
        await navigator.clipboard.writeText(email.textContent.trim());
        aviso.textContent = "E-mail copiado!";
      } catch {
        // Permite copiar manualmente em navegadores que bloqueiam a área de transferência.
        const faixa = document.createRange();
        faixa.selectNodeContents(email);
        const selecao = window.getSelection();
        selecao.removeAllRanges();
        selecao.addRange(faixa);
        aviso.textContent = "E-mail selecionado para copiar";
      }
      tempoAviso = setTimeout(() => {aviso.textContent = "";},2400);
    });
  }

  for (const meta of metas) {
    const li = document.createElement("li");
    li.innerHTML = `
      <button type="button" class="m-item">
        <span class="m-check"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10l4 4 8-8"/></svg></span>
        <span class="m-label"></span>
        <span class="m-pontos">+${meta.xp} XP</span>
      </button>`;
    const botao = meta.botao = li.querySelector("button");
    li.querySelector(".m-label").textContent = meta.titulo;
    botao.addEventListener("click", () => {
      painel.close();
      if (meta.id === "clientes" || meta.id === "contato") {
        const secao = meta.id === "clientes" ? clientes : $("#orcamento");
        const alvo = meta.id === "clientes" ? $(".clientes .perfil") : secao;
        alvo.focus({preventScroll:true});
        secao.scrollIntoView({block:"center", behavior:reduzido.matches ? "instant" : "smooth"});
        return;
      }
      if (meta.id === "longos" || meta.id === "curtos") {
        if (formato !== meta.id) mostrarLista(meta.id);
        const capa = filmes[destaque]?.cartao.querySelector(".capa");
        capa?.focus({preventScroll:true});
        capa?.scrollIntoView({block:"nearest",inline:"center",behavior:reduzido.matches ? "instant" : "smooth"});
      }
    });
    $(".m-lista").append(li);
  }

  function atualizarPainel() {
    let xp = 0;
    for (const meta of metas) {
      const feita = feitas.has(meta.id);
      if (feita) xp += meta.xp;
      meta.botao.classList.toggle("concluida",feita);
      const estado = feita ? "concluída" : "pendente";
      meta.botao.setAttribute("aria-label",meta.titulo + ", " + meta.xp + " XP, " + estado);
    }
    $("#xp-atual").textContent = xp;
    $("#m-total").textContent = feitas.size + " de " + metas.length + " concluídas";
    $(".m-barra").setAttribute("aria-valuenow",xp);
    $(".m-avanco").style.width = (100 * xp / xpMaximo) + "%";
    botaoMissoes.classList.toggle("completou", feitas.size === metas.length);
  }

  function carregarProgresso() {
    try {
      for (const meta of metas) {
        if (localStorage.getItem(prefixo + meta.id) === "1") feitas.add(meta.id);
      }
    } catch { /* Se o navegador bloquear o armazenamento, o progresso vale nesta página. */ }
    atualizarPainel();
  }
  carregarProgresso();
  window.addEventListener("storage", ev => {
    if (ev.key === null) feitas.clear();
    else if (!ev.key.startsWith(prefixo)) return;
    else if (ev.newValue === null) feitas.delete(ev.key.slice(prefixo.length));
    carregarProgresso();
  });

  function comemorar() {
    if (reduzido.matches || !botaoMissoes.animate) return;
    botaoMissoes.animate([{transform:"scale(1)"},{transform:"scale(1.07)"},{transform:"scale(1)"}],
      {duration:420,easing:"ease-out"});
    if (feitas.size !== metas.length) return;
    for (let i=0; i<16; i++) {
      const fita = document.createElement("i");
      fita.className = "m-fita";
      fita.setAttribute("aria-hidden","true");
      botaoMissoes.append(fita);
      const angulo = i * Math.PI/8, raio = 45 + (i%3)*14;
      const x = Math.cos(angulo)*raio, y = Math.sin(angulo)*raio;
      const animacao = fita.animate([
        {opacity:0,transform:"translate(0,0)"},
        {opacity:1,offset:.18},
        {opacity:0,transform:`translate(${x}px,${y+22}px) rotate(${150+i*24}deg)`}
      ],{duration:720+i*13,easing:"cubic-bezier(.12,.65,.38,1)",fill:"both"});
      animacao.onfinish = animacao.oncancel = () => fita.remove();
    }
  }
  function mostrarPremio() {
    if (!avisoPendente || cinema.open || document.hidden) return;
    clearTimeout(fimDoAviso);
    $("#premio span").textContent = feitas.size === metas.length ? "Todas as missões concluídas!" : "Missão concluída!";
    $("#premio strong").textContent = "+" + avisoPendente + " XP";
    avisoPendente = 0;
    premio.hidden = false;
    comemorar();
    fimDoAviso = setTimeout(() => {premio.hidden = true;},3200);
  }
  function concluir(id) {
    const meta = metas.find(m => m.id === id);
    if (!meta || feitas.has(id)) return;
    feitas.add(id);
    try { localStorage.setItem(prefixo+id,"1"); } catch { /* Continua em memória. */ }
    atualizarPainel();
    avisoPendente += meta.xp;
    mostrarPremio();
  }
  // Somente o player aberto pela pessoa pontua. A prévia em loop nunca chama esta função.
  function registrarReproducao(p) {
    if (p === principal && cinema.open && !document.hidden) concluir(p.formato);
  }
  botaoMissoes.addEventListener("click",() => {
    premio.hidden = true;
    botaoMissoes.setAttribute("aria-expanded","true");
    painel.showModal();
  });
  $("#missoes .m-fechar").addEventListener("click",() => painel.close());
  painel.addEventListener("close",() => botaoMissoes.setAttribute("aria-expanded","false"));
  painel.addEventListener("click",ev => {
    if (ev.target !== painel) return;
    const r = painel.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) painel.close();
  });

  function lerVideo(item) {
    try {
      if (typeof item === "string") item = {url:item};
      const link = new URL(item.url);
      if (!["http:","https:"].includes(link.protocol)) return null;
      const dominio = link.hostname.replace(/^(www\.|m\.)/, "");
      const partes = link.pathname.split("/").filter(Boolean);
      if (!["youtube.com","youtu.be","youtube-nocookie.com"].includes(dominio)) {
        return {id:null, url:link.href, inicio:0, titulo:item.titulo || "",
                previa:item.previa || link.href, arquivo:item.arquivo || link.href};
      }
      const id = dominio === "youtu.be" ? partes[0] :
        link.searchParams.get("v") || (["shorts","embed","live"].includes(partes[0]) && partes[1]);
      if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
      const t = link.searchParams.get("t") || link.searchParams.get("start") || "0";
      const [,h,m,s] = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i) || [];
      const inicio = Number(h || 0)*3600 + Number(m || 0)*60 + Number(s || 0);
      return {
        id, inicio, titulo:item.titulo || "", previa:item.previa || "", arquivo:item.arquivo || "",
        url:"https://www.youtube.com/watch?v=" + id + (inicio ? "&t=" + inicio + "s" : "")
      };
    } catch { return null; }
  }

  function legenda(i, chave = formato, filme = filmes[i]) {
    return filme.titulo || (chave === "longos" ? "Vídeo longo " : "Vídeo curto ") + (i+1);
  }

  // A capa do próprio vídeo só serve de alternativa se faltar autoplay ou houver demora excessiva.
  function atualizarCapa(filme) {
    if (!filme.id || !filme.capa) return;
    if (filme.video || (servido && !pausado && !filme.falhou && !filme.embed?.lenta)) {
      filme.miniatura?.remove();
      filme.miniatura = null;
      return;
    }
    if (filme.miniatura) return;
    const imagem = filme.miniatura = new Image();
    imagem.className = "miniatura";
    imagem.alt = "";
    imagem.decoding = "async";
    const fontes = ["maxresdefault", "hqdefault"];
    function tentar() {
      if (filme.miniatura !== imagem) return;
      if (fontes.length) imagem.src = "https://i.ytimg.com/vi/" + filme.id + "/" + fontes.shift() + ".jpg";
    }
    imagem.onload = () => {
      // Em vídeos sem miniatura em alta o YouTube pode responder com uma imagem de 120px.
      if (imagem.naturalWidth < 300) return tentar();
      if (filme.miniatura === imagem && filme.capa.isConnected) filme.capa.append(imagem);
    };
    imagem.onerror = tentar;
    tentar();
  }

  // Manter o iframe no mesmo lugar evita uma nova navegação ao voltar à aba.
  function obterLista(chave) {
    if (listas.has(chave)) return listas.get(chave);
    const lista = config[chave].map(lerVideo).filter(Boolean);
    listas.set(chave, lista);
    lista.forEach((filme,i) => {
      const cartao = $("#item").content.firstElementChild.cloneNode(true);
      cartao.hidden = true;
      cartao.querySelectorAll(".arte, .assistir, .play, .previa").forEach(el => el.remove());
      const capa = filme.capa = cartao.querySelector(".capa");
      capa.style.background = "transparent";
      capa.setAttribute("aria-label", "Assistir com som — " + legenda(i,chave,filme));
      capa.addEventListener("click", () => abrir(i,capa));
      filme.cartao = cartao;
      filme.ativo = false;
      galeria.append(cartao);
      cartao.addEventListener("focusin", () => {
        if (movel.matches && i !== destaque && cartao.matches(":focus-within") &&
            cartao.querySelector(":focus-visible")) centralizar(i);
      });
    });
    return lista;
  }

  function mostrarLista(chave) {
    pausarPrevias();
    for (const f of filmes) f.cartao.hidden = true;
    formato = chave;
    document.body.dataset.format = chave;
    filmes = obterLista(chave);
    destaque = 0;
    for (const btn of filtros) btn.setAttribute("aria-pressed", String(btn.dataset.filter === chave));
    paginas.replaceChildren();
    galeria.setAttribute("aria-label", "Vídeos " + chave);
    $("#resultado").textContent = filmes.length + " vídeos " + chave;
    filmes.forEach((filme,i) => {
      filme.cartao.hidden = false;
      filme.falhou = false;
      if (filme.previa && !filme.video) criarPreviaDireta(filme,filme.capa);
      atualizarCapa(filme);
      const ponto = document.createElement("button");
      ponto.type = "button";
      ponto.setAttribute("aria-label","Mostrar " + legenda(i));
      ponto.addEventListener("click", () => centralizar(i));
      paginas.append(ponto);
    });
    galeria.scrollTo({left:0,behavior:"instant"});
    marcar(0);
    if (!filmes.length) {
      $("#resultado").textContent = "Nenhum vídeo neste formato.";
      return;
    }
    atualizarPrevias();
    if (!reduzido.matches && galeria.animate) {
      galeria.animate([{opacity:.74,transform:"translateY(4px)"},{opacity:1,transform:"none"}],
        {duration:190,easing:"ease-out"});
    }
  }

  function centralizar(i,animar = true) {
    if (!movel.matches || !filmes[i]) return;
    const caixa = filmes[i].cartao.getBoundingClientRect();
    const x = caixa.left + caixa.width/2 - document.documentElement.clientWidth/2;
    galeria.scrollBy({left:x,behavior:animar && !reduzido.matches ? "smooth" : "instant"});
  }
  function marcar(i) {
    destaque = i;
    filmes.forEach((filme,n) => {
      filme.cartao.classList.toggle("atual",n === i);
      paginas.children[n].setAttribute("aria-current",String(n === i));
    });
  }
  function maisProximo() {
    const meio = document.documentElement.clientWidth/2;
    let distancia = Infinity, melhor = 0;
    filmes.forEach((f,i) => {
      const box = f.cartao.getBoundingClientRect();
      const d = Math.abs(box.left + box.width/2 - meio);
      if (d < distancia) { distancia = d; melhor = i; }
    });
    return melhor;
  }

  // Caminho opcional para links diretos de MP4 ou WebM.
  function criarPreviaDireta(filme, capa) {
    const v = document.createElement("video");
    filme.video = v;
    v.muted = v.defaultMuted = true;
    v.loop = v.playsInline = true;
    v.autoplay = false;
    v.preload = "metadata";
    v.className = "previa";
    Object.assign(v.style,{objectFit:"cover",pointerEvents:"none",zIndex:"2"});
    v.controls = false;
    v.disablePictureInPicture = true;
    v.disableRemotePlayback = true;
    v.setAttribute("aria-hidden","true");
    v.setAttribute("muted","");
    v.setAttribute("playsinline","");
    v.setAttribute("webkit-playsinline","");
    v.tabIndex = -1;
    v.addEventListener("loadeddata", () => v.classList.add("pronta"));
    v.addEventListener("error", () => {
      if (filme.video !== v) return;
      filme.video = null;
      v.remove();
      filme.previa = "";
      filme.ativo = false;
      if (filme.cartao.hidden) return;
      atualizarCapa(filme);
      atualizarPrevias();
    },{once:true});
    capa.append(v);
    v.src = filme.previa;
  }
  // Um player preparado fica mudo, sem autoplay e sem cronômetro até sua aba abrir.
  function criarPreviaYT(filme) {
    if (filme.embed || filme.falhou || !filme.id || !servido) return;
    const params = new URLSearchParams({
      autoplay:filme.ativo ? 1 : 0, mute:1, controls:0, loop:1, playlist:filme.id,
      playsinline:1, rel:0, iv_load_policy:3, disablekb:1, fs:0,
      enablejsapi:1, origin:location.origin
    });
    if (filme.inicio) params.set("start",filme.inicio);
    const iframe = document.createElement("iframe");
    iframe.className = "autoplay-card-preview";
    iframe.title = "";
    iframe.tabIndex = -1;
    iframe.setAttribute("aria-hidden","true");
    iframe.allow = "autoplay; encrypted-media";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.loading = "eager";
    Object.assign(iframe.style,{
      position:"absolute",inset:"0",width:"100%",height:"100%",display:"block",
      pointerEvents:"none",border:"0",zIndex:"2",borderRadius:"inherit",
      opacity:"0",transition:reduzido.matches ? "none" : "opacity 140ms ease"
    });
    const previa = filme.embed = {iframe, player:null, pronta:false, exibida:false};
    iframe.addEventListener("error",() => falhaNaPrevia(filme,previa),{once:true});
    iframe.src = hostYT + "/embed/" + filme.id + "?" + params;
    filme.cartao.querySelector(".quadro").append(iframe);
    conectarPrevia(filme);
  }
  function removerEmbed(filme) {
    const anterior = filme.embed;
    if (!anterior) return;
    filme.embed = null;
    clearTimeout(anterior.espera);
    filme.capa.classList.remove("esperando");
    try { anterior.player?.destroy?.(); } catch { /* O iframe pode já ter sido removido. */ }
    anterior.iframe.remove();
  }
  function falhaNaPrevia(filme,p) {
    if (filme.embed !== p) return;
    filme.falhou = true;
    removerEmbed(filme);
    if (filme.ativo) atualizarCapa(filme);
  }
  function emPausa() {
    return pausado || document.hidden || cinema.open;
  }

  function exibir(filme,p,player) {
    if (!player.isMuted()) player.mute();
    if (!filme.ativo || emPausa()) return player.pauseVideo();
    if (p.exibida) return;
    p.exibida = true;
    p.lenta = false;
    clearTimeout(p.espera);
    atualizarCapa(filme);
    filme.capa.classList.remove("esperando");
    p.iframe.style.opacity = "1";
    agendarPreparo();
  }
  function iniciar(filme,p,player) {
    if (!filme.ativo || emPausa()) return;
    player.mute();
    const estado = player.getPlayerState();
    if (estado === YT.PlayerState.PLAYING) exibir(filme,p,player);
    else if (estado !== YT.PlayerState.BUFFERING) player.playVideo();
  }
  function conectarPrevia(filme) {
    const p = filme.embed;
    if (!apiOk || !p || p.player) return;
    try {
      p.player = new YT.Player(p.iframe, {host:hostYT, events:{
        onReady:({target}) => {
          if (p !== filme.embed) return;
          p.pronta = true;
          if (filme.ativo && !emPausa()) iniciar(filme,p,target);
          else {
            target.mute();
            if ([YT.PlayerState.PLAYING,YT.PlayerState.BUFFERING].includes(target.getPlayerState())) target.pauseVideo();
          }
        },
        onStateChange:({data,target}) => {
          if (p !== filme.embed || data !== YT.PlayerState.PLAYING) return;
          exibir(filme,p,target);
        },
        onAutoplayBlocked:() => {
          if (filme.ativo && !p.exibida) falhaNaPrevia(filme,p);
        },
        onError:() => falhaNaPrevia(filme,p)
      }});
    } catch { falhaNaPrevia(filme,p); }
  }

  // Não disputar a rede com as primeiras prévias nem antecipar downloads na economia de dados.
  function podePreparar() {
    const rede = navigator.connection;
    return servido && !emPausa() && apiOk && !rede?.saveData &&
      !["slow-2g","2g","3g"].includes(rede?.effectiveType) &&
      !(navigator.deviceMemory && navigator.deviceMemory < 4);
  }
  function proximoPreparo() {
    const outra = obterLista(formato === "longos" ? "curtos" : "longos");
    const limite = movel.matches ? 1 : outra.length;
    return outra.slice(0,limite).find(f => f.id && !f.previa && !f.embed && !f.falhou);
  }
  function agendarPreparo() {
    if (prepararDepois || !podePreparar()) return;
    if (filmes.some(f => f.ativo && f.id && !f.previa && !f.falhou && !f.embed?.exibida)) return;
    if (!proximoPreparo()) return;
    prepararDepois = setTimeout(() => {
      prepararDepois = 0;
      if (!podePreparar()) return;
      const f = proximoPreparo();
      if (f) criarPreviaYT(f);
      agendarPreparo();
    }, 360);
  }
  function antecipar(chave) {
    if (formato === chave || !podePreparar()) return;
    const f = proximoPreparo();
    if (f) criarPreviaYT(f);
  }
  function suspender(f) {
    f.ativo = false;
    if (f.video) {
      f.video.autoplay = false;
      f.video.pause();
    }
    const p = f.embed;
    if (!p) return;
    clearTimeout(p.espera);
    f.capa.classList.remove("esperando");
    if (pausado) removerEmbed(f);
    else if (p.pronta) p.player.pauseVideo();
  }
  function pausarPrevias() {
    clearTimeout(prepararDepois);
    prepararDepois = 0;
    for (const filme of filmes) suspender(filme);
  }
  function ativar(f) {
    if (f.ativo) return;
    f.ativo = true;
    if (f.video) {
      f.video.muted = f.video.autoplay = true;
      if (f.video.paused) f.video.play().catch(() => {});
      return;
    }
    if (!f.embed) criarPreviaYT(f);
    const p = f.embed;
    if (!p) return;
    if (!p.exibida && !p.lenta) {
      f.capa.classList.add("esperando");
      // Se a rede estiver muito lenta, não destruir o player nem perder o que já carregou.
      p.espera = setTimeout(() => {
        if (p !== f.embed || !f.ativo || p.exibida) return;
        p.lenta = true;
        f.capa.classList.remove("esperando");
        atualizarCapa(f);
      }, 10000);
    }
    if (p.pronta) {
      // Enfileirar o play mesmo se a confirmação da pausa anterior ainda não chegou.
      p.player.mute();
      p.player.playVideo();
    }
  }
  function atualizarPrevias() {
    if (emPausa()) return pausarPrevias();
    if (!filmes.length) return;
    if (filmes.some(f => f.id && !f.previa)) carregarApi();
    // No carrossel, priorizar o centro e os cartões que entram pelas laterais.
    const largura = movel.matches ? filmes[destaque].cartao.offsetWidth : 0;
    const alcance = largura ? Math.max(1,Math.ceil((galeria.clientWidth/largura - 1)/2)) : filmes.length;
    ativar(filmes[destaque]);
    filmes.forEach((f,i) => {
      if (Math.abs(i-destaque) <= alcance) ativar(f);
      else if (f.ativo) suspender(f);
    });
    agendarPreparo();
  }

  function frame(filme,titulo) {
    const params = new URLSearchParams({
      autoplay:1, mute:0, playsinline:1, rel:0, hl:"pt-BR", controls:1,
      start:filme.inicio, fs:1, enablejsapi:1, origin:location.origin
    });
    const iframe = document.createElement("iframe");
    iframe.title = titulo;
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.src = hostYT + "/embed/" + filme.id + "?" + params;
    return iframe;
  }
  function pararPrincipal() {
    const p = principal;
    principal = null;
    if (!p) return;
    clearTimeout(p.timeout);
    clearTimeout(p.lento);
    $("#espera").hidden = true;
    if (p.video) {
      p.video.pause();
      p.video.removeAttribute("src");
      p.video.load();
    }
    p.player?.destroy?.();
    tela.replaceChildren();
  }
  function alternativa(p,mensagem) {
    if (p !== principal) return;
    pararPrincipal();
    const texto = document.createElement("div");
    texto.className = "indisponivel";
    texto.textContent = mensagem;
    const link = $("#youtube").cloneNode(true);
    link.removeAttribute("id");
    link.hidden = false;
    link.textContent = filmes[indice].id ? "Assistir no YouTube" : "Abrir vídeo";
    texto.append(link);
    tela.append(texto);
  }
  function conectarPrincipal(p) {
    if (!apiOk || !p?.iframe || p !== principal || p.player) return;
    try {
      p.player = new YT.Player(p.iframe, {host:hostYT, events:{
        onReady:({target}) => {
          if (p !== principal) return;
          clearTimeout(p.timeout);
          target.unMute();
          if (target.getVolume() === 0) target.setVolume(80);
          if (target.getPlayerState() === YT.PlayerState.UNSTARTED) target.playVideo();
          if (target.getPlayerState() === YT.PlayerState.PLAYING) registrarReproducao(p);
          const titulo = target.getVideoData?.()?.title;
          if (titulo && !filmes[indice].titulo) $("#titulo-filme").textContent = titulo;
        },
        onStateChange:({data}) => {
          if (principal !== p) return;
          if (data === YT.PlayerState.PLAYING) registrarReproducao(p);
          if ([YT.PlayerState.PLAYING, YT.PlayerState.PAUSED, YT.PlayerState.ENDED].includes(data)) {
            clearTimeout(p.lento);
            $("#espera").hidden = true;
          }
        },
        onAutoplayBlocked:() => {
          if (principal !== p) return;
          clearTimeout(p.lento);
          $("#espera").textContent = "Toque em play no vídeo para começar.";
          $("#espera").hidden = false;
        },
        onError:() => alternativa(p,"Este vídeo não pôde ser exibido aqui.")
      }});
    } catch { /* O iframe com controles continua disponível sem a API. */ }
  }
  function abrir(i,origem) {
    if (!filmes.length) return;
    if (origem) anteriorFoco = origem;
    pararPrincipal();
    indice = (i + filmes.length) % filmes.length;
    const f = filmes[indice];
    // Um arquivo aberto pelo disco não envia a identificação de um site.
    if (!f.arquivo && location.protocol === "file:" && !cinema.open) {
      window.open(f.url,"_blank","noopener");
      return;
    }
    pausarPrevias();
    $("#titulo-filme").textContent = f.titulo || "Ryan Lima";
    $("#youtube").href = f.url;
    $("#youtube").hidden = !f.id;
    $("#posicao").textContent = (indice+1) + " / " + filmes.length;
    if (!cinema.open) cinema.showModal();
    const p = principal = {formato};
    if (f.arquivo) {
      const video = p.video = document.createElement("video");
      video.controls = video.playsInline = true;
      video.muted = false;
      video.style.cssText = "width:100%;height:100%;display:block;";
      video.addEventListener("playing", () => registrarReproducao(p));
      video.src = f.arquivo;
      video.addEventListener("error", () => alternativa(p,"Não foi possível abrir o arquivo completo."),{once:true});
      tela.replaceChildren(video);
      video.play().catch(() => {});
      return;
    }
    if (!servido) {
      alternativa(p,"Para ver o player incorporado, abra o site pelo GitHub Pages ou por um servidor local.");
      return;
    }
    p.iframe = frame(f,legenda(indice));
    tela.replaceChildren(p.iframe);
    // Mantém o player nativo se só a API estiver bloqueada.
    p.iframe.addEventListener("load",() => {p.carregou = true;});
    p.timeout = setTimeout(() => {
      if (principal === p && !p.carregou) alternativa(p,"Não foi possível carregar o player.");
    },18000);
    p.lento = setTimeout(() => {
      if (principal !== p || !p.player?.getPlayerState) return;
      const estado = p.player.getPlayerState();
      if (estado === YT.PlayerState.BUFFERING || estado === YT.PlayerState.UNSTARTED) {
        $("#espera").textContent = "O carregamento está demorando. Você também pode abrir o vídeo no YouTube.";
        $("#espera").hidden = false;
      }
    }, 8500);
    carregarApi();
    conectarPrincipal(p);
  }

  function fechar() {
    if (!cinema.open) return;
    pararPrincipal();
    cinema.close();
    if (movel.matches) { marcar(indice); centralizar(indice,false); }
    const paraFocar = movel.matches || !anteriorFoco || anteriorFoco.hidden ?
      filmes[indice].cartao.querySelector(".capa") : anteriorFoco;
    paraFocar?.focus({preventScroll:true});
    mostrarPremio();
    atualizarPrevias();
  }
  cinema.addEventListener("cancel",ev => {ev.preventDefault(); fechar();});
  cinema.addEventListener("click",ev => {if (ev.target === cinema) fechar();});
  cinema.addEventListener("keydown",ev => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
      ev.preventDefault(); abrir(indice + (ev.key === "ArrowRight" ? 1 : -1));
    }
  });
  $("#anterior-filme").addEventListener("click",() => abrir(indice-1));
  $("#proximo-filme").addEventListener("click",() => abrir(indice+1));
  $("#fechar-filme").addEventListener("click",fechar);
  filtros.forEach(botao => {
    const chave = botao.dataset.filter;
    botao.addEventListener("pointerenter", e => {
      if (e.pointerType === "mouse") antecipar(chave);
    });
    botao.addEventListener("focus", () => {
      if (botao.matches(":focus-visible")) antecipar(chave);
    });
    botao.addEventListener("click", () => {
      if (formato !== chave) mostrarLista(chave);
    });
  });

  function atualizarMovimento() {
    document.body.classList.toggle("pausa",pausado);
    for (const lista of listas.values()) {
      for (const filme of lista) {
        if (pausado) removerEmbed(filme);
        else filme.falhou = false;
        if (!filme.cartao.hidden) atualizarCapa(filme);
      }
    }
    atualizarPrevias();
  }
  reduzido.addEventListener("change",ev => {pausado = ev.matches; atualizarMovimento();});

  function atualizarRolagem() {
    if (movel.matches) {
      const novo = maisProximo();
      if (novo !== destaque) {
        marcar(novo);
        atualizarPrevias();
      }
    }
  }
  galeria.addEventListener("scroll",atualizarRolagem,{passive:true});
  window.addEventListener("resize",() => {
    centralizar(destaque,false);
    atualizarRolagem();
    atualizarPrevias();
  });
  document.addEventListener("visibilitychange",() => {
    if (!document.hidden) mostrarPremio();
    if (document.hidden) {
      principal?.player?.pauseVideo?.();
      principal?.video?.pause();
    }
    atualizarPrevias();
  });
  window.addEventListener("pagehide",() => {pausarPrevias(); pararPrincipal(); if (cinema.open) cinema.close();});
  window.addEventListener("pageshow",atualizarPrevias);
  window.addEventListener("online",() => {
    filmes.forEach(f => {
      if (f.falhou || f.embed?.lenta) {
        removerEmbed(f);
        f.ativo = f.falhou = false;
        atualizarCapa(f);
      }
    });
    atualizarPrevias();
  });
  function carregarApi() {
    if (!servido || apiIniciada) return;
    apiIniciada = true;
    window.onYouTubeIframeAPIReady = () => {
      apiOk = true;
      for (const lista of listas.values()) lista.forEach(conectarPrevia);
      conectarPrincipal(principal);
    };
    if (window.YT?.Player) { window.onYouTubeIframeAPIReady(); return; }
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      apiIniciada = false;
      for (const lista of listas.values()) {
        for (const filme of lista) if (filme.embed) falhaNaPrevia(filme,filme.embed);
      }
      script.remove();
    };
    document.head.append(script);
  }
  document.body.classList.toggle("pausa",pausado);
  mostrarLista(formato);
})();
