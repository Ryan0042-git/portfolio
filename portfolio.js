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
  let formato = "longos";
  let filmes = [];
  let indice = 0;
  let destaque = 0;
  let principal = null;
  let anteriorFoco = null;
  let versao = 0;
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
  // As missões ficam aqui para facilitar a inclusão de novos objetivos.
  // Use concluir("id") no evento correspondente. Os totais são calculados sozinhos.
  const metas = [
    { id:"longos", titulo:"Assistir a um vídeo longo", xp:50 },
    { id:"curtos", titulo:"Assistir a um Short", xp:30 },
    { id:"contato", titulo:"Clicar em Contato", xp:20 }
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
  // O atalho leva à seção. Os canais também contam para a mesma missão.
  const contato = $("#contato");
  const email = $("#email-ryan span");
  const copiar = $("#copiar-email");
  const aviso = $(".aviso-copia");
  let tempoAviso;
  contato.addEventListener("click", () => concluir("contato"));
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
      if (meta.id === "contato") return contato.click();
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

  function legenda(i) {
    return filmes[i].titulo || (formato === "longos" ? "Vídeo longo " : "Vídeo curto ") + (i+1);
  }

  // Reservada aos casos em que o autoplay está indisponível.
  // Durante o carregamento, só se vê o fundo neutro do próprio cartão.
  function atualizarCapa(filme) {
    if (!filme.id || !filme.capa) return;
    if (filme.video || (servido && !pausado && !filme.falhou)) {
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

  function mostrarLista(chave) {
    descartarPrevias();
    versao++;
    const seq = versao;
    formato = chave;
    document.body.dataset.format = chave;
    filmes = config[chave].map(lerVideo).filter(Boolean);
    destaque = 0;
    for (const btn of filtros) btn.setAttribute("aria-pressed", String(btn.dataset.filter === chave));
    galeria.replaceChildren();
    paginas.replaceChildren();
    galeria.setAttribute("aria-label", "Vídeos " + chave);
    $("#resultado").textContent = filmes.length + " vídeos " + chave;
    filmes.forEach((filme,i) => {
      const cartao = $("#item").content.firstElementChild.cloneNode(true);
      // Retira a arte do modelo antes de inserir o cartão na página.
      cartao.querySelectorAll(".arte, .assistir, .play, .previa").forEach(el => el.remove());
      const capa = filme.capa = cartao.querySelector(".capa");
      capa.style.background = "transparent";
      capa.setAttribute("aria-label", "Assistir com som — " + legenda(i));
      capa.addEventListener("click", () => abrir(i,capa));
      filme.cartao = cartao;
      galeria.append(cartao);
      if (filme.previa) criarPreviaDireta(filme,capa);
      atualizarCapa(filme);
      const ponto = document.createElement("button");
      ponto.type = "button";
      ponto.setAttribute("aria-label","Mostrar " + legenda(i));
      ponto.addEventListener("click", () => centralizar(i));
      paginas.append(ponto);
      cartao.addEventListener("focusin", () => {
        if (movel.matches && i !== destaque && cartao.matches(":focus-within") &&
            cartao.querySelector(":focus-visible")) centralizar(i);
      });
    });
    galeria.scrollTo({left:0,behavior:"instant"});
    marcar(0);
    if (!filmes.length) {
      $("#resultado").textContent = "Nenhum vídeo neste formato.";
      return;
    }
    if (!reduzido.matches && galeria.animate) {
      galeria.animate([{opacity:.35,transform:"translateY(7px)"},{opacity:1,transform:"none"}],
        {duration:360,easing:"cubic-bezier(.2,.65,.3,1)"});
    }
    requestAnimationFrame(() => { if (seq === versao) atualizarPrevias(); });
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
    v.autoplay = !pausado && !document.hidden;
    v.preload = pausado ? "metadata" : "auto";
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
      atualizarCapa(filme);
      atualizarPrevias();
    },{once:true});
    capa.append(v);
    v.src = filme.previa;
  }
  // Cada cartão monta e descarta seu próprio player de prévia.
  // O cartão recebe o clique e o vídeo ampliado usa outro player, com som.
  function criarPreviaYT(filme) {
    if (filme.embed || filme.falhou || !filme.id || !servido) return;
    const params = new URLSearchParams({
      autoplay:1, mute:1, controls:0, loop:1, playlist:filme.id,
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
      opacity:"0",transition:reduzido.matches ? "none" : "opacity 220ms ease"
    });
    const previa = filme.embed = {iframe, player:null, pronta:false, suspensa:false};
    // A prévia aparece somente quando o YouTube confirma a reprodução.
    previa.espera = setTimeout(() => falhaNaPrevia(filme,previa),30000);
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
    try { anterior.player?.destroy?.(); } catch { /* O iframe pode já ter sido removido. */ }
    anterior.iframe.remove();
  }
  function falhaNaPrevia(filme,previa) {
    if (filme.embed !== previa) return;
    filme.falhou = true;
    removerEmbed(filme);
    atualizarCapa(filme);
  }
  function emPausa() {
    return pausado || document.hidden || cinema.open;
  }
  function conectarPrevia(filme) {
    const p = filme.embed;
    if (!apiOk || !p || p.player) return;
    try {
      p.player = new YT.Player(p.iframe, {host:hostYT, events:{
        onReady:({target}) => {
          if (p !== filme.embed) return;
          p.pronta = true;
          target.mute();
          // A API pode conectar depois que o iframe começou a tocar.
          if (target.getPlayerState?.() === YT.PlayerState.PLAYING) {
            clearTimeout(p.espera);
            p.iframe.style.opacity = "1";
          }
          if (emPausa()) {
            p.suspensa = true;
            target.pauseVideo();
          }
        },
        onStateChange:({data,target}) => {
          if (p !== filme.embed || data !== YT.PlayerState.PLAYING) return;
          clearTimeout(p.espera);
          p.iframe.style.opacity = "1";
          if (!target.isMuted()) target.mute();
          if (emPausa()) {
            p.suspensa = true;
            target.pauseVideo();
          }
        },
        onAutoplayBlocked:() => falhaNaPrevia(filme,p),
        onError:() => falhaNaPrevia(filme,p)
      }});
    } catch { falhaNaPrevia(filme,p); }
  }
  function pausarPrevias() {
    for (const filme of filmes) {
      if (filme.video) {
        filme.video.autoplay = false;
        filme.video.pause();
      }
      const p = filme.embed;
      if (!p) continue;
      if (pausado || !p.pronta) {
        removerEmbed(filme);
      } else if (!p.suspensa) {
        p.suspensa = true;
        p.player.pauseVideo();
      }
    }
  }
  function descartarPrevias() {
    for (const filme of filmes) {
      removerEmbed(filme);
      const v = filme.video;
      if (!v) continue;
      filme.video = null;
      v.pause();
      v.removeAttribute("src");
      v.load();
      v.remove();
    }
  }
  function atualizarPrevias() {
    if (emPausa()) return pausarPrevias();
    for (const filme of filmes) {
      if (filme.video) {
        const v = filme.video;
        if (v.paused) {
          v.muted = v.autoplay = true;
          v.play().catch(() => {});
        }
      } else if (!filme.embed) {
        criarPreviaYT(filme);
      } else if (filme.embed.suspensa && filme.embed.pronta) {
        const p = filme.embed;
        p.suspensa = false;
        p.player.mute();
        p.player.playVideo();
      }
    }
    if (filmes.some(f => f.embed)) carregarApi();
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
  filtros.forEach(botao => botao.addEventListener("click",() => {
    if (formato !== botao.dataset.filter) mostrarLista(botao.dataset.filter);
  }));

  function atualizarMovimento() {
    document.body.classList.toggle("pausa",pausado);
    for (const filme of filmes) {
      if (!pausado) filme.falhou = false;
      atualizarCapa(filme);
    }
    atualizarPrevias();
  }
  reduzido.addEventListener("change",ev => {pausado = ev.matches; atualizarMovimento();});

  function atualizarRolagem() {
    if (movel.matches) {
      const novo = maisProximo();
      if (novo !== destaque) marcar(novo);
    }
  }
  galeria.addEventListener("scroll",atualizarRolagem,{passive:true});
  window.addEventListener("resize",() => {centralizar(destaque,false); atualizarRolagem();});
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
    filmes.forEach(f => {f.falhou = false; atualizarCapa(f);});
    atualizarPrevias();
  });
  function carregarApi() {
    if (!servido || apiIniciada) return;
    apiIniciada = true;
    window.onYouTubeIframeAPIReady = () => {
      apiOk = true;
      filmes.forEach(conectarPrevia);
      conectarPrincipal(principal);
    };
    if (window.YT?.Player) { window.onYouTubeIframeAPIReady(); return; }
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      apiIniciada = false;
      for (const filme of filmes) if (filme.embed) falhaNaPrevia(filme,filme.embed);
      script.remove();
    };
    document.head.append(script);
  }
  mostrarLista(formato);
  atualizarMovimento();
})();
