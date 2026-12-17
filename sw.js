/* Direitos Claros — cópia guardada no aparelho (offline)
   Só guarda arquivos do próprio site e as bibliotecas públicas que ele já usa.
   Nunca guarda dado pessoal, PDF, foto ou resultado de ninguém: tudo isso
   continua só no aparelho, como sempre foi.
   Ao publicar uma versão nova do site, troque o número da VERSION abaixo
   para a cópia antiga ser limpa na ativação. Mesmo sem trocar, o HTML é
   buscado na rede primeiro quando há internet, então correção nova aparece
   sem precisar limpar cache na mão. */
const VERSION = "dc-v14-2026-12-16";
const CACHE_PAGINAS = VERSION + "-paginas";
const CACHE_BIBLIOTECAS = "dc-bibliotecas-v1"; // fica entre versões: OCR/PDF já baixados não baixam de novo

const PAGINAS = [
  "/",
  "/index.html",
  "/cpf-ou-cnpj-2027/",
  "/calculadora-de-rescisao/",
  "/conferidor-de-contracheque/",
  "/teto-do-mei-2027/",
  "/nanoempreendedor/",
  "/privacidade/",
  "/capa.png",
  "/icon.svg",
  "/manifest.webmanifest"
];

/* Bibliotecas públicas que o site já carrega (PDF, leitor de foto e fontes).
   Guardadas depois do primeiro uso para funcionarem sem internet também. */
const BIBLIOTECAS = [
  "cdnjs.cloudflare.com",
  "cdn.jsdelivr.net",
  "tessdata.projectnaptha.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_PAGINAS)
      .then((cache) => Promise.allSettled(
        PAGINAS.map((url) => fetch(url, { cache: "reload" }).then((res) => {
          if (res && res.ok) return cache.put(url, res);
        }))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(
        nomes
          .filter((nome) => nome !== CACHE_PAGINAS && nome !== CACHE_BIBLIOTECAS)
          .map((nome) => caches.delete(nome))
      ))
      .then(() => self.clients.claim())
  );
});

function chaveDaPagina(url) {
  // /cpf-ou-cnpj-2027/?v=19 e /cpf-ou-cnpj-2027/ são a mesma cópia guardada.
  return url.pathname;
}

async function redePrimeiro(request, url) {
  const cache = await caches.open(CACHE_PAGINAS);
  const chave = chaveDaPagina(url);
  const controller = new AbortController();
  const relogio = setTimeout(() => controller.abort(), 5000);
  try {
    const resposta = await fetch(request, { signal: controller.signal });
    clearTimeout(relogio);
    if (resposta && resposta.ok) {
      cache.put(chave, resposta.clone()).catch(() => {});
    }
    return resposta;
  } catch (e) {
    clearTimeout(relogio);
    const guardada = await cache.match(chave, { ignoreSearch: true });
    if (guardada) return guardada;
    // Sem internet e sem cópia daquela página: entrega a principal guardada.
    const principal = await cache.match("/", { ignoreSearch: true });
    if (principal && request.mode === "navigate") return principal;
    throw e;
  }
}

async function copiaPrimeiro(request, nomeDoCache, chave) {
  const cache = await caches.open(nomeDoCache);
  const guardada = await cache.match(chave || request, { ignoreSearch: true });
  const daRede = fetch(request).then((resposta) => {
    if (resposta && (resposta.ok || resposta.type === "opaque")) {
      cache.put(chave || request, resposta.clone()).catch(() => {});
    }
    return resposta;
  }).catch(() => null);
  if (guardada) {
    daRede.catch(() => {}); // atualiza a cópia por trás, sem travar a pessoa
    return guardada;
  }
  const resposta = await daRede;
  if (resposta) return resposta;
  throw new Error("sem internet e sem cópia guardada");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.headers && request.headers.get && request.headers.get("range")) return;

  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  if (url.origin === self.location.origin) {
    const ehPagina = request.mode === "navigate" ||
      url.pathname.endsWith("/") || url.pathname.endsWith(".html");
    if (ehPagina) {
      event.respondWith(redePrimeiro(request, url));
      return;
    }
    const ehArquivoDoSite = /\.(png|jpg|jpeg|svg|webp|ico|css|js|webmanifest)$/.test(url.pathname);
    if (ehArquivoDoSite) {
      event.respondWith(copiaPrimeiro(request, CACHE_PAGINAS, url.pathname));
    }
    return; // qualquer outra coisa do domínio: rede normal, sem guardar
  }

  if (BIBLIOTECAS.includes(url.hostname)) {
    event.respondWith(copiaPrimeiro(request, CACHE_BIBLIOTECAS));
  }
  // Fora da lista (WhatsApp, Facebook, gov.br etc.): rede normal, nada é guardado.
});
