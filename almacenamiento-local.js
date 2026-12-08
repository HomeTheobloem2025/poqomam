/* almacenamiento-local.js
 * Sustituye la API (/api/...) por localStorage. Las páginas no necesitan servidor.
 * Claves: edu_resultados (lista de resultados), edu_usuarios (progreso de pagina1).
 */
(function () {
  var KEY_RES = 'edu_resultados';
  var KEY_USR = 'edu_usuarios';
  var fetchOriginal = window.fetch ? window.fetch.bind(window) : null;

  function leer(k, def) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; }
    catch (e) { return def; }
  }
  function guardar(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function respuesta(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  function primero(o, claves) {
    for (var i = 0; i < claves.length; i++) {
      if (o[claves[i]] !== undefined && o[claves[i]] !== null) return o[claves[i]];
    }
    return null;
  }
  function leerCuerpo(init) {
    var b = init && init.body;
    if (!b) return {};
    if (typeof FormData !== 'undefined' && b instanceof FormData) {
      var o = {}; b.forEach(function (v, k) { o[k] = v; }); return o;
    }
    if (typeof b === 'string') { try { return JSON.parse(b); } catch (e) { return {}; } }
    return {};
  }
  function permitido(nombre) {
    var L = window.USUARIOS_PERMITIDOS;
    if (!L) return true; /* páginas sin lista: no se restringe */
    var n = String(nombre || '').trim().toLowerCase();
    return L.some(function (x) { return x.usuario.toLowerCase() === n; });
  }
  function nombreOficial(nombre) {
    var L = window.USUARIOS_PERMITIDOS || [];
    var n = String(nombre || '').trim().toLowerCase();
    for (var i = 0; i < L.length; i++) if (L[i].usuario.toLowerCase() === n) return L[i].usuario;
    return nombre;
  }
  function num(v) { var n = Number(v); return isNaN(n) ? 0 : n; }

  function manejar(url, init) {
    var u = new URL(url, location.href);
    var ruta = u.pathname.replace(/^\/+/, '');
    var metodo = ((init && init.method) || 'GET').toUpperCase();
    var d = leerCuerpo(init);

    /* ---- pagina1: usuarios y progreso ---- */
    if (/^api\/usuarios\/obtenerprogreso$/i.test(ruta)) {
      var nom = u.searchParams.get('usuario');
      if (!permitido(nom)) return respuesta({ mensaje: 'Usuario no autorizado' }, 404);
      var usuarios = leer(KEY_USR, {});
      var p = usuarios[nombreOficial(nom)] || { usuario: nombreOficial(nom), puntajeTotal: 0,
        record: 0, aciertos: 0, errores: 0, quizzesCompletados: 0 };
      return respuesta(p);
    }
    if (/^api\/usuarios\/guardarregistro$/i.test(ruta)) {
      /* El registro de usuarios nuevos está deshabilitado */
      return respuesta({ mensaje: 'El registro está deshabilitado' }, 403);
    }
    if (/^api\/usuarios\/actualizarprogreso$/i.test(ruta)) {
      if (!permitido(d.Usuario)) return respuesta({ mensaje: 'Usuario no autorizado' }, 403);
      var us2 = leer(KEY_USR, {});
      var clave = nombreOficial(d.Usuario);
      var ant = us2[clave] || { usuario: clave };
      ant.puntajeTotal = num(d.PuntajeTotal);
      ant.record = num(d.Record);
      ant.aciertos = num(d.Aciertos);
      ant.errores = num(d.Errores);
      ant.quizzesCompletados = num(d.QuizzesCompletados);
      us2[clave] = ant;
      guardar(KEY_USR, us2);
      return respuesta({ ok: true });
    }

    /* ---- resto de páginas: se guarda el resultado del quiz ---- */
    if (metodo === 'POST') {
      var lista = leer(KEY_RES, []);
      lista.push({
        id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        pagina: location.pathname.split('/').pop() || 'index.html',
        endpoint: '/' + ruta,
        fecha: new Date().toISOString(),
        nombre: primero(d, ['nombre', 'nombreEstudiante', 'NombreEstudiante', 'nombrePersona', 'nombre_estudiante']),
        punteo: primero(d, ['punteo', 'punteoTotal', 'PunteoTotal', 'punteo_total', 'puntaje']),
        preguntasResueltas: primero(d, ['preguntasResueltas', 'PreguntasResueltas', 'preguntas_resueltas']),
        errores: primero(d, ['errores', 'Errores']),
        datos: d
      });
      guardar(KEY_RES, lista);
      /* pagina2 espera {status:'exito'}; las demás solo revisan res.ok */
      return respuesta({ status: 'exito', ok: true });
    }
    return respuesta({ mensaje: 'Ruta no soportada' }, 404);
  }

  window.fetch = function (url, init) {
    var s = typeof url === 'string' ? url : (url && url.url) || '';
    if (/^\/?api\//i.test(s) || /^https?:\/\/[^/]+\/api\//i.test(s)) {
      try { return Promise.resolve(manejar(s, init)); }
      catch (e) { return Promise.resolve(respuesta({ mensaje: String(e) }, 500)); }
    }
    return fetchOriginal ? fetchOriginal(url, init) : Promise.reject(new Error('fetch no disponible'));
  };

  /* utilidades para el docente (consola o resultados.html) */
  window.EduStorage = {
    resultados: function () { return leer(KEY_RES, []); },
    usuarios: function () { return leer(KEY_USR, {}); },
    borrarTodo: function () { localStorage.removeItem(KEY_RES); localStorage.removeItem(KEY_USR); }
  };
})();
