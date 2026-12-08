(function () {
  "use strict";

  var ORIGEM_PAI = "*";
  var FONTE_FILHO = "brl-entregavel";
  var FONTE_PAI = "brl-academia";
  var ESPERA_GRAVACAO = 600;

  var pendentes = {};
  var proximoId = 1;
  var memoria = {};
  var sessao = {
    userId: null,
    nome: "",
    email: "",
    empresa: "",
    ehEquipe: false,
    podeEscrever: false,
    somenteLeitura: true,
  };
  var timerGravacao = null;
  var iniciado = false;

  function enviar(mensagem) {
    mensagem.fonte = FONTE_FILHO;
    try {
      window.parent.postMessage(mensagem, ORIGEM_PAI);
    } catch (e) {
    }
  }

  function pedir(tipo, extra) {
    return new Promise(function (resolve, reject) {
      var id = proximoId++;
      pendentes[id] = { resolve: resolve, reject: reject };
      var mensagem = { tipo: tipo, id: id };
      if (extra) {
        for (var chave in extra) {
          if (Object.prototype.hasOwnProperty.call(extra, chave)) mensagem[chave] = extra[chave];
        }
      }
      enviar(mensagem);
      setTimeout(function () {
        if (!pendentes[id]) return;
        delete pendentes[id];
        reject(new Error("A plataforma nao respondeu"));
      }, 20000);
    });
  }

  window.addEventListener("message", function (evento) {
    var dado = evento.data;
    if (!dado || dado.fonte !== FONTE_PAI) return;

    if (dado.tipo === "resposta") {
      var alvo = pendentes[dado.id];
      if (!alvo) return;
      delete pendentes[dado.id];
      if (dado.ok) alvo.resolve(dado.valor);
      else alvo.reject(new Error(dado.erro || "Falhou"));
      return;
    }

    if (dado.tipo === "guardar-agora") {
      gravarAgora();
      return;
    }

    if (dado.tipo === "abrir") {
      if (iniciado) return;
      iniciado = true;
      aplicarSessao(dado.sessao);
      hidratar(dado.dados);
      aoTerminarDeCarregar(function () {
        executarAdiados();
        vigiarCampos();
      });
    }
  });

  function relacional() {
    return window.BRL_MODO === "relacional";
  }

  function aplicarTema(tema) {
    try {
      document.documentElement.setAttribute("data-tema", tema === "dark" ? "dark" : "light");
    } catch (e) {
      return;
    }
  }

  function aplicarSessao(nova) {
    if (!nova) return;
    aplicarTema(nova.tema);
    sessao.userId = nova.userId || null;
    sessao.nome = nova.nome || "";
    sessao.email = nova.email || "";
    sessao.empresa = nova.empresa || "";
    sessao.ehEquipe = !!nova.ehEquipe;
    sessao.podeEscrever = !!nova.podeEscrever;
    sessao.somenteLeitura = !nova.podeEscrever;
    window.BRL_SESSAO = sessao;
  }

  function hidratar(dados) {
    memoria = {};
    if (!dados) return;
    for (var chave in dados) {
      if (!Object.prototype.hasOwnProperty.call(dados, chave)) continue;
      var registro = dados[chave];
      if (!registro || typeof registro !== "object") continue;
      if (registro.t === "j") {
        try {
          memoria[chave] = JSON.stringify(registro.v);
        } catch (e) {
        }
      } else if (typeof registro.v === "string") {
        memoria[chave] = registro.v;
      }
    }
  }

  function serializar() {
    var saida = {};
    for (var chave in memoria) {
      if (!Object.prototype.hasOwnProperty.call(memoria, chave)) continue;
      var texto = memoria[chave];
      try {
        saida[chave] = { t: "j", v: JSON.parse(texto) };
      } catch (e) {
        saida[chave] = { t: "s", v: texto };
      }
    }
    return saida;
  }

  var estadoRelacional = null;
  var timerRelacional = null;

  function gravarRelacional(imediato) {
    if (sessao.somenteLeitura || estadoRelacional === null) return Promise.resolve(false);
    if (timerRelacional) {
      clearTimeout(timerRelacional);
      timerRelacional = null;
    }
    if (!imediato) {
      return new Promise(function (resolve) {
        timerRelacional = setTimeout(function () {
          timerRelacional = null;
          gravarRelacional(true).then(resolve, function () {
            resolve(false);
          });
        }, ESPERA_GRAVACAO);
      });
    }
    return pedir("salvar", { estado: estadoRelacional }).then(
      function () {
        return true;
      },
      function () {
        enviar({ tipo: "falhou-gravacao" });
        return false;
      },
    );
  }

  window.BRL_DADOS = {
    carregar: function () {
      return pedir("ler", {}).catch(function () {
        return null;
      });
    },
    salvar: function (estado) {
      estadoRelacional = estado;
      return gravarRelacional(false);
    },
    salvarAgora: function (estado) {
      if (estado !== undefined) estadoRelacional = estado;
      return gravarRelacional(true);
    },
    sessao: function () {
      return sessao;
    },
  };

  function agendarGravacao() {
    if (relacional()) return;
    if (sessao.somenteLeitura) return;
    if (timerGravacao) clearTimeout(timerGravacao);
    timerGravacao = setTimeout(function () {
      timerGravacao = null;
      pedir("gravar", { dados: serializar() }).catch(function () {
        enviar({ tipo: "falhou-gravacao" });
      });
    }, ESPERA_GRAVACAO);
  }

  function gravarAgora() {
    if (relacional()) {
      gravarRelacional(true);
      return;
    }
    if (sessao.somenteLeitura) return;
    if (timerGravacao) {
      clearTimeout(timerGravacao);
      timerGravacao = null;
    }
    enviar({ tipo: "gravar", id: proximoId++, dados: serializar() });
  }

  var Armazem = {
    getItem: function (chave) {
      var k = String(chave);
      return Object.prototype.hasOwnProperty.call(memoria, k) ? memoria[k] : null;
    },
    setItem: function (chave, valor) {
      memoria[String(chave)] = String(valor);
      agendarGravacao();
    },
    removeItem: function (chave) {
      delete memoria[String(chave)];
      agendarGravacao();
    },
    clear: function () {
      memoria = {};
      agendarGravacao();
    },
    key: function (indice) {
      var chaves = Object.keys(memoria);
      return indice >= 0 && indice < chaves.length ? chaves[indice] : null;
    },
  };

  Object.defineProperty(Armazem, "length", {
    get: function () {
      return Object.keys(memoria).length;
    },
  });

  try {
    Object.defineProperty(window, "localStorage", { value: Armazem, configurable: true });
    Object.defineProperty(window, "sessionStorage", { value: Armazem, configurable: true });
  } catch (e) {
    window.localStorage = Armazem;
    window.sessionStorage = Armazem;
  }

  window.storage = {
    get: function (chave) {
      var valor = Armazem.getItem(chave);
      return Promise.resolve(valor === null ? null : { value: valor });
    },
    set: function (chave, valor) {
      Armazem.setItem(chave, valor);
      return Promise.resolve(true);
    },
    delete: function (chave) {
      Armazem.removeItem(chave);
      return Promise.resolve(true);
    },
  };

  function usuario() {
    return {
      id: function () {
        return Promise.resolve(sessao.userId);
      },
      name: function () {
        return Promise.resolve(sessao.nome);
      },
      can: function (permissao) {
        if (permissao === "data.write") return Promise.resolve(sessao.podeEscrever);
        return Promise.resolve(true);
      },
      canEdit: function () {
        return Promise.resolve(sessao.ehEquipe);
      },
      profiles: function (ids) {
        return pedir("perfis", { ids: ids || [] }).catch(function () {
          return {};
        });
      },
    };
  }

  function ultimoPedaco(caminho) {
    var pedacos = String(caminho).split("/");
    return pedacos[pedacos.length - 1];
  }

  function instantaneo(valor, id) {
    var existe = valor !== null && valor !== undefined;
    return {
      exists: existe,
      id: id,
      data: function () {
        return existe ? valor : {};
      },
    };
  }

  function banco() {
    return {
      doc: function (caminho) {
        var chave = "doc:" + caminho;
        var id = ultimoPedaco(caminho);
        return {
          id: id,
          get: function () {
            var bruto = Armazem.getItem(chave);
            if (bruto !== null) {
              try {
                return Promise.resolve(instantaneo(JSON.parse(bruto), id));
              } catch (e) {
                return Promise.resolve(instantaneo(null, id));
              }
            }
            if (!sessao.userId || id === sessao.userId) {
              return Promise.resolve(instantaneo(null, id));
            }
            return pedir("documento", { caminho: caminho })
              .then(function (valor) {
                return instantaneo(valor, id);
              })
              .catch(function () {
                return instantaneo(null, id);
              });
          },
          set: function (valor) {
            Armazem.setItem(chave, JSON.stringify(valor));
            return Promise.resolve(true);
          },
        };
      },
      collection: function (nome) {
        return {
          get: function () {
            return pedir("colecao", { nome: nome })
              .then(function (linhas) {
                var docs = (linhas || []).map(function (linha) {
                  return instantaneo(linha.dados, linha.id);
                });
                return { empty: docs.length === 0, size: docs.length, docs: docs };
              })
              .catch(function () {
                return { empty: true, size: 0, docs: [] };
              });
          },
        };
      },
    };
  }

  function downloads() {
    return {
      save: function (opcoes) {
        var nome = (opcoes && opcoes.filename) || "arquivo.txt";
        var conteudo = (opcoes && opcoes.data) || "";
        try {
          var blob = new Blob([conteudo], { type: "application/octet-stream" });
          var url = URL.createObjectURL(blob);
          var ancora = document.createElement("a");
          ancora.href = url;
          ancora.download = nome;
          document.body.appendChild(ancora);
          ancora.click();
          document.body.removeChild(ancora);
          setTimeout(function () {
            URL.revokeObjectURL(url);
          }, 4000);
          return Promise.resolve(true);
        } catch (e) {
          return Promise.reject(e);
        }
      },
    };
  }

  window.claude = {
    use: function (capacidade) {
      if (capacidade === "user") return Promise.resolve(usuario());
      if (capacidade === "db") return Promise.resolve(banco());
      if (capacidade === "downloads") return Promise.resolve(downloads());
      return Promise.resolve(null);
    },
  };

  function valorDaSessao(qual) {
    if (qual === "nome") return sessao.nome;
    if (qual === "empresa") return sessao.empresa;
    if (qual === "email") return sessao.email;
    return "";
  }

  function preencherCampos() {
    var receita = window.BRL_PREENCHER;
    if (!receita) return;
    for (var seletor in receita) {
      if (!Object.prototype.hasOwnProperty.call(receita, seletor)) continue;
      var regra = receita[seletor];
      if (typeof regra === "string") regra = { valor: regra };
      var valor = valorDaSessao(regra.valor);
      if (!valor) continue;
      var alvos = document.querySelectorAll(seletor);
      for (var i = 0; i < alvos.length; i++) {
        var campo = alvos[i];
        if (!campo.value) {
          campo.value = valor;
          campo.dispatchEvent(new Event("input", { bubbles: true }));
          campo.dispatchEvent(new Event("change", { bubbles: true }));
        }
        if (regra.travar) {
          campo.readOnly = true;
          campo.setAttribute("aria-readonly", "true");
        }
      }
    }
  }

  function vigiarCampos() {
    if (!window.BRL_PREENCHER) return;
    preencherCampos();
    var agendado = null;
    var observador = new MutationObserver(function () {
      if (agendado) return;
      agendado = setTimeout(function () {
        agendado = null;
        preencherCampos();
      }, 80);
    });
    observador.observe(document.body, { childList: true, subtree: true });
  }

  function aoTerminarDeCarregar(acao) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", acao, { once: true });
      return;
    }
    acao();
  }

  function executarAdiados() {
    var adiados = document.querySelectorAll('script[type="text/brl-adiado"]');
    for (var i = 0; i < adiados.length; i++) {
      var antigo = adiados[i];
      var novo = document.createElement("script");
      if (antigo.src) novo.src = antigo.src;
      else novo.textContent = antigo.textContent;
      antigo.parentNode.replaceChild(novo, antigo);
    }
    enviar({ tipo: "pronto" });
  }

  window.addEventListener("pagehide", gravarAgora);
  window.addEventListener("beforeunload", gravarAgora);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") gravarAgora();
  });

  document.addEventListener("keydown", function (evento) {
    if (evento.key === "Escape") enviar({ tipo: "fechar" });
  });

  enviar({ tipo: "ola" });

  setTimeout(function () {
    if (iniciado) return;
    iniciado = true;
    window.BRL_SESSAO = sessao;
    aoTerminarDeCarregar(executarAdiados);
  }, 6000);

  window.BRL_PONTE = {
    sessao: function () {
      return sessao;
    },
    gravarAgora: gravarAgora,
  };
})();
