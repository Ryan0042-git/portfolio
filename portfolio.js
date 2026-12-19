(() => {
  "use strict";
  const config = window.PORTFOLIO;
  const $ = selector => document.querySelector(selector);
  const galeria = $("#galeria");
  const paginas = $("#paginacao");
  const cinema = $("#cinema");
  const tela = $("#tela");
  const filtros = [...document.querySelectorAll("[data-filter]")];
  const movimento = $("#movimento");
  const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)");
  const movel = window.matchMedia("(max-width: 1099px)");
  const servido = ["http:", "https:"].includes(location.protocol);
  let pausado = reduzido.matches;
  let formato = "longos";
  let filmes = [];
  let indice = 0;
  let destaque = 0;
  let previa = null;
  let principal = null;
  let anteriorFoco = null;
  let adiar;
  let versao = 0;
  let apiOk = false;
  let apiFalhou = false;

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
  if (/^(mailto:|https:\/\/)/i.test(config.contato)) {
    $("#contato").href = config.contato;
    $("#contato").hidden = false;
  }

  function lerVideo(item) {
    try {
      const link = new URL(item.url);
      const dominio = link.hostname.replace(/^(www\.|m\.)/, "");
      const partes = link.pathname.split("/").filter(Boolean);
      if (!["youtube.com","youtu.be","youtube-nocookie.com"].includes(dominio)) return null;
      const id = dominio === "youtu.be" ? partes[0] :
        link.searchParams.get("v") || (["shorts","embed","live"].includes(partes[0]) && partes[1]);
      if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
      const t = link.searchParams.get("t") || link.searchParams.get("start") || "0";
      const [,h,m,s] = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i) || [];
      const inicio = Number(h || 0)*3600 + Number(m || 0)*60 + Number(s || 0);
      return {
        id, inicio, titulo:item.titulo || "",
        url:"https://www.youtube.com/watch?v=" + id + (inicio ? "&t=" + inicio + "s" : "")
      };
    } catch { return null; }
  }

  function legenda(i) {
    return filmes[i].titulo || (formato === "longos" ? "Vídeo longo " : "Vídeo curto ") + (i+1);
  }

  function criarMiniatura(filme,botao) {
    const imagem = new Image();
    imagem.className = "miniatura";
    imagem.alt = "";
    imagem.decoding = "async";
    const fontes = ["maxresdefault", "hqdefault"];
    function tentar() {
      if (fontes.length) imagem.src = "https://i.ytimg.com/vi/" + filme.id + "/" + fontes.shift() + ".jpg";
    }
    imagem.onload = () => {
      // Em vídeos sem miniatura em alta o YouTube pode responder com uma imagem de 120px.
      if (imagem.naturalWidth < 300) return tentar();
      botao.querySelector(".arte").after(imagem);
    };
    imagem.onerror = tentar;
    tentar();
  }

  function mostrarLista(chave) {
    pararPrevia();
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
      const capa = cartao.querySelector(".capa");
      const assistir = cartao.querySelector(".assistir");
      for (const botao of [capa,assistir]) {
        botao.setAttribute("aria-label", "Assistir com som — " + legenda(i));
        botao.addEventListener("click", () => abrir(i, botao));
      }
      filme.cartao = cartao;
      galeria.append(cartao);
      criarMiniatura(filme,capa);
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
    requestAnimationFrame(() => { if (seq === versao) verificarPrevia(); });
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

  // O player só é iniciado com mais de metade do quadro visível.
  function visivel(i) {
    const box = filmes[i].cartao.querySelector(".quadro").getBoundingClientRect();
    const w = Math.min(document.documentElement.clientWidth,box.right)-Math.max(0,box.left);
    const h = Math.min(innerHeight,box.bottom)-Math.max(0,box.top);
    return box.width >= 200 && box.height >= 200 && w > 0 && h > 0 && w*h > box.width*box.height*.5;
  }

  function frame(filme,comSom,titulo) {
    const params = new URLSearchParams({
      autoplay:comSom ? 1 : 0, playsinline:1, rel:0, hl:"pt-BR", controls:comSom ? 1 : 0,
      start:filme.inicio, fs:comSom ? 1 : 0, enablejsapi:1, origin:location.origin
    });
    const iframe = document.createElement("iframe");
    iframe.title = titulo;
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.src = "https://www.youtube.com/embed/" + filme.id + "?" + params;
    return iframe;
  }
  function pararPrevia() {
    clearTimeout(adiar);
    if (!previa) return;
    const p = previa;
    previa = null;
    clearTimeout(p.timeout);
    clearTimeout(p.rotacao);
    p.player?.destroy?.();
    p.slot.replaceChildren();
    p.slot.hidden = true;
    p.capa.hidden = false;
    p.assistir.hidden = true;
  }
  function podeTocar() {
    return apiOk && !pausado && !document.hidden && !cinema.open && filmes.length > 0;
  }
  function verificarPrevia(inicio = movel.matches ? destaque : 0) {
    if (!podeTocar()) { pararPrevia(); return; }
    if (previa && visivel(previa.i) && (!movel.matches || previa.i === destaque)) return;
    pararPrevia();
    const quantos = movel.matches ? 1 : filmes.length;
    for (let n = 0; n < quantos; n++) {
      const i = (inicio + n) % filmes.length;
      if (!filmes[i].falhou && visivel(i)) {
        iniciarPrevia(i);
        break;
      }
    }
  }
  function iniciarPrevia(i) {
    const f = filmes[i], cartao = f.cartao;
    const p = previa = {
      i, slot:cartao.querySelector(".previa"), capa:cartao.querySelector(".capa"),
      assistir:cartao.querySelector(".assistir"), tocou:false
    };
    const iframe = frame(f,false,"Prévia sem som — " + legenda(i));
    const comFoco = document.activeElement === p.capa;
    p.capa.hidden = true;
    p.slot.hidden = false;
    p.assistir.hidden = false;
    if (comFoco) p.assistir.focus({preventScroll:true});
    p.slot.replaceChildren(iframe);
    function seguir() {
      if (previa !== p) return;
      const proximo = movel.matches ? destaque : (i+1)%filmes.length;
      pararPrevia();
      verificarPrevia(proximo);
    }
    function falha() {
      if (previa !== p) return;
      f.falhou = true;
      pararPrevia();
      // Devolve a capa no caso de conexão lenta. A outra prévia pode tentar depois.
      if (!movel.matches) adiar = setTimeout(() => verificarPrevia((i+1)%filmes.length), 2500);
    }
    function planejar() {
      clearTimeout(p.rotacao);
      if (!movel.matches && filmes.filter(item => !item.falhou).length > 1) {
        p.rotacao = setTimeout(seguir, Math.max(5,config.segundosDePrevia || 12)*1000);
      }
    }
    p.timeout = setTimeout(falha,8000);
    try {
      p.player = new YT.Player(iframe, {events:{
        onReady:({target}) => {
          if (previa !== p) return;
          if (!podeTocar() || !visivel(i)) { pararPrevia(); return; }
          target.mute();
          target.playVideo();
        },
        onStateChange:({data,target}) => {
          if (previa !== p) return;
          if (data === YT.PlayerState.PLAYING) {
            clearTimeout(p.timeout);
            if (!target.isMuted()) target.mute();
            if (!p.tocou) planejar();
            p.tocou = true;
          } else if (data === YT.PlayerState.ENDED) {
            if (movel.matches || filmes.filter(item => !item.falhou).length === 1) {
              target.seekTo(f.inicio,true);
              target.playVideo();
            } else seguir();
          } else if (data === YT.PlayerState.PAUSED && p.tocou && podeTocar() && visivel(i)) {
            // O clique no próprio player pausa a prévia. Abre a sessão completa
            // apenas se o foco estiver dentro desse player, nunca ao trocar de aba.
            if (document.activeElement === iframe && document.hasFocus()) abrir(i,p.assistir);
          }
        },
        onAutoplayBlocked:falha,
        onError:falha
      }});
    } catch { falha(); }
  }

  function pararPrincipal() {
    const p = principal;
    principal = null;
    if (!p) return;
    clearTimeout(p.timeout);
    clearTimeout(p.lento);
    $("#espera").hidden = true;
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
    link.textContent = "Assistir no YouTube";
    texto.append(link);
    tela.append(texto);
  }
  function conectarPrincipal(p) {
    if (!apiOk || !p || p !== principal || p.player) return;
    try {
      p.player = new YT.Player(p.iframe, {events:{
        onReady:({target}) => {
          if (p !== principal) return;
          clearTimeout(p.timeout);
          target.unMute();
          if (target.getVolume() === 0) target.setVolume(80);
          if (target.getPlayerState() === YT.PlayerState.UNSTARTED) target.playVideo();
          const titulo = target.getVideoData?.()?.title;
          if (titulo && !filmes[indice].titulo) $("#titulo-filme").textContent = titulo;
        },
        onStateChange:({data}) => {
          if (principal !== p) return;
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
    pararPrevia();
    pararPrincipal();
    indice = (i + filmes.length) % filmes.length;
    const f = filmes[indice];
    // Um arquivo aberto pelo disco não envia a identificação de um site.
    if (location.protocol === "file:") {
      window.open(f.url,"_blank","noopener");
      return;
    }
    $("#titulo-filme").textContent = f.titulo || "Ryan Lima";
    $("#youtube").href = f.url;
    $("#posicao").textContent = (indice+1) + " / " + filmes.length;
    if (!cinema.open) cinema.showModal();
    const p = principal = {};
    if (!servido) {
      alternativa(p,"Para ver o player incorporado, abra o site pelo GitHub Pages ou por um servidor local.");
      return;
    }
    p.iframe = frame(f,true,legenda(indice));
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
    adiar = setTimeout(() => verificarPrevia(indice),350);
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
    movimento.querySelector("span").textContent = pausado ? "Ativar movimento" : "Pausar movimento";
    movimento.querySelector("use").setAttribute("href",pausado ? "#play" : "#pause");
    movimento.title = pausado ? "Ativar o fundo e as prévias" : "Pausar o fundo e as prévias";
    if (!pausado) filmes.forEach(f => {f.falhou = false;});
    verificarPrevia();
  }
  movimento.addEventListener("click",() => {pausado = !pausado; atualizarMovimento();});
  reduzido.addEventListener("change",ev => {pausado = ev.matches; atualizarMovimento();});

  function atualizarRolagem() {
    if (movel.matches) {
      const novo = maisProximo();
      if (novo !== destaque) marcar(novo);
    }
    if (previa && (!visivel(previa.i) || (movel.matches && previa.i !== destaque))) pararPrevia();
    clearTimeout(adiar);
    adiar = setTimeout(() => verificarPrevia(),160);
  }
  galeria.addEventListener("scroll",atualizarRolagem,{passive:true});
  window.addEventListener("scroll",atualizarRolagem,{passive:true});
  window.addEventListener("resize",() => {centralizar(destaque,false); atualizarRolagem();});
  movel.addEventListener("change",() => {pararPrevia(); atualizarRolagem();});
  document.addEventListener("visibilitychange",() => {
    if (document.hidden) {
      pararPrevia();
      principal?.player?.pauseVideo?.();
    } else verificarPrevia();
  });
  window.addEventListener("pagehide",() => {pararPrevia(); pararPrincipal(); if (cinema.open) cinema.close();});
  window.addEventListener("pageshow",() => verificarPrevia());
  function carregarApi() {
    if (!servido) return;
    window.onYouTubeIframeAPIReady = () => {
      apiOk = true;
      apiFalhou = false;
      conectarPrincipal(principal);
      verificarPrevia();
    };
    if (window.YT?.Player) { window.onYouTubeIframeAPIReady(); return; }
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {apiFalhou = true; script.remove();};
    document.head.append(script);
  }
  window.addEventListener("online",() => {
    if (apiFalhou) carregarApi();
    if (!cinema.open) mostrarLista(formato);
  });
  mostrarLista(formato);
  atualizarMovimento();
  carregarApi();
})();
