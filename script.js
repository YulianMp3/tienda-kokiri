document.addEventListener('DOMContentLoaded', () => {
  // ==========================
  // 1. AUDIO Y EFECTOS
  // ==========================
  const btnMusica = document.getElementById('btnMusica');
  const volumen = document.getElementById('volumen');

  const audioTienda = new Audio('Tienda.mp3');
  audioTienda.loop = true;
  audioTienda.volume = 0.3;

  const sonidoCorazon = new Audio('Corazon.mp3');
  sonidoCorazon.volume = 0.7;

  let audioCtx = null;

  function reproducirSonidoCofre() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const notas = [
      { freq: 523.25, dur: 0.08 }, // C5
      { freq: 587.33, dur: 0.08 }, // D5
      { freq: 659.25, dur: 0.08 }, // E5
      { freq: 783.99, dur: 0.08 }, // G5
      { freq: 1046.5, dur: 0.24 } // C6
    ];

    let inicio = audioCtx.currentTime;
    const volGeneral = audioTienda ? Math.min(0.45, Math.max(0.1, audioTienda.volume)) : 0.3;

    notas.forEach((nota) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(nota.freq, inicio);

      gain.gain.setValueAtTime(0.001, inicio);
      gain.gain.exponentialRampToValueAtTime(volGeneral * 0.35, inicio + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, inicio + nota.dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(inicio);
      osc.stop(inicio + nota.dur + 0.02);

      inicio += nota.dur;
    });
  }

  if (btnMusica) {
    btnMusica.addEventListener('click', () => {
      if (audioTienda.paused) {
        audioTienda.play()
          .then(() => {
            btnMusica.textContent = '⏸️ Pausa';
          })
          .catch((error) => {
            console.error('Error al reproducir Tienda.mp3:', error);
            alert("⚠️ No se pudo reproducir 'Tienda.mp3'. Revisa la consola (F12).");
          });
      } else {
        audioTienda.pause();
        btnMusica.textContent = '▶️ Música';
      }
    });
  }

  if (volumen) {
    volumen.addEventListener('input', (e) => {
      audioTienda.volume = e.target.value;
    });
  }

  // ==========================
  // 2. DATOS, CIFRADO, IDB Y TOASTIFY
  // ==========================
  const DB_NAME = 'CoolCenterKokiriDB';
  const DB_VERSION = 1;
  const STORE_USUARIOS = 'usuarios';

  const STORAGE_SESION = 'kokiri_sesion_segura_v2';
  const STORAGE_RUPIAS = 'kokiri_rupias_final_v1';
  const PRECIO_COFRE = 75;
  const SALT_APP = 'KokiriHyrule_DWC_2026::';

  function hashFallback(texto) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < texto.length; i++) {
      const ch = texto.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= ch + i;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `fnv2_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
  }

  async function encriptarPassword(password) {
    const entrada = `${SALT_APP}${password}`;
    if (window.crypto && window.crypto.subtle) {
      try {
        const buffer = new TextEncoder().encode(entrada);
        const digest = await window.crypto.subtle.digest('SHA-256', buffer);
        const hex = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        return `sha256:${hex}`;
      } catch {
        return hashFallback(entrada);
      }
    }
    return hashFallback(entrada);
  }

  function mostrarToast(texto, tipo = 'exito') {
    const bgColor =
      tipo === 'error'
        ? 'linear-gradient(135deg, #c62828, #8e0000)'
        : 'linear-gradient(135deg, #2e7d32, #1b5e20)';

    if (typeof Toastify === 'function') {
      Toastify({
        text: texto,
        duration: 3000,
        gravity: 'top',
        position: 'right',
        close: true,
        style: {
          background: bgColor,
          color: '#f0e6d2',
          border: '1px solid #81c784',
          borderRadius: '10px',
          fontWeight: 'bold'
        }
      }).showToast();
    }
  }

  function abrirBaseDatos() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB no está disponible en este navegador.'));
        return;
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_USUARIOS)) {
          const store = db.createObjectStore(STORE_USUARIOS, { keyPath: 'usuario' });
          store.createIndex('correo', 'correo', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function obtenerTodosUsuariosIDB() {
    const db = await abrirBaseDatos();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_USUARIOS, 'readonly');
      const store = tx.objectStore(STORE_USUARIOS);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  async function guardarUsuarioIDB(usuarioObj) {
    const db = await abrirBaseDatos();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_USUARIOS, 'readwrite');
      const store = tx.objectStore(STORE_USUARIOS);
      const req = store.put(usuarioObj);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  const USUARIOS_BASE = [
    {
      nombre: 'Link',
      usuario: 'link',
      correo: 'link@kokiri.hyrule',
      passwordPlano: 'kokiri123',
      tienda: 'kokiri',
      rupias: 250
    },
    {
      nombre: 'Princesa Zelda',
      usuario: 'zelda',
      correo: 'zelda@hyrule.real',
      passwordPlano: 'trifuerza123',
      tienda: 'hyrule',
      rupias: 1500
    },
    {
      nombre: 'Saria',
      usuario: 'saria',
      correo: 'saria@bosque.perdido',
      passwordPlano: 'ocarina123',
      tienda: 'bosque',
      rupias: 250
    }
  ];

  async function crearUsuariosBaseEncriptados() {
    const lista = [];
    for (const u of USUARIOS_BASE) {
      const passwordHash = await encriptarPassword(u.passwordPlano);
      lista.push({
        nombre: u.nombre,
        usuario: u.usuario,
        correo: u.correo,
        passwordHash,
        tienda: u.tienda,
        rupias: u.rupias
      });
    }
    return lista;
  }

  const ORDEN_PASILLOS = [
    'Armas y Defensa',
    'Salud y Pociones',
    'Magia y Reliquias',
    'Bosque y Música',
    'Bolsitas de Rupias'
  ];

  const INSIGNIAS_TIENDA = {
    kokiri: '🗡️ Link',
    hyrule: '👑 Zelda',
    bosque: '🎶 Saria',
    todas: '🗡️ 👑 🎶'
  };

  const PREMIOS_COFRE = [
    { icono: '💎', titulo: '¡Rupia Morada Encontrada!', detalle: 'Ganaste +160 Rupias de bonificación.', bonusRupias: 160, esCorazon: false },
    { icono: '🪙', titulo: '¡Monedas Sueltas!', detalle: 'Ganaste +90 Rupias escondidas en el fondo.', bonusRupias: 90, esCorazon: false },
    { icono: '❤️', titulo: '¡Corazón de la Suerte!', detalle: '¡Qué suerte! Ganaste +50 Rupias y un espíritu vital.', bonusRupias: 50, esCorazon: true },
    { icono: '🧚', titulo: '¡Hada Bromista!', detalle: 'El hada se llevó 25 Rupias jugando, pero te dejó un buen susto.', bonusRupias: -25, esCorazon: false },
    { icono: '🪨', titulo: '¡Piedra del Bosque!', detalle: 'Solo había una piedra lisa... no recuperas rupias esta vez.', bonusRupias: 0, esCorazon: false },
    { icono: '🎶', titulo: '¡Eco de la Ocarina!', detalle: 'Una melodía suave te recompensa con +110 Rupias.', bonusRupias: 110, esCorazon: false }
  ];

  function asegurarOchoCaracteristicas(prod, tiendaNombre) {
    const base = Array.isArray(prod.extras) ? [...prod.extras] : [];
    const complementos = [
      `Categoría: ${prod.pasillo}`,
      `Precio oficial: ${prod.precioRupias} Rupias`,
      `Sucursal: ${tiendaNombre}`,
      `Código de inventario: KC-${String(prod.id).padStart(3, '0')}`,
      'Garantía de calidad Cool Center Hyrule',
      'Disponibilidad inmediata para envío o entrega',
      'Empaque protector del Bosque Kokiri',
      'Compatible con compras en carrito y recargas'
    ];
    for (const item of complementos) {
      if (base.length >= 8) break;
      base.push(item);
    }
    return base;
  }

  const TIENDAS_INFO = {
    kokiri: {
      titulo: 'Tienda Kokiri — Equipamiento de Link',
      cofre: { nombre: 'Cofre Misterioso Kokiri', icono: '🧰', pasillo: 'Magia y Reliquias' },
      productos: [
        { id: 1, pasillo: 'Armas y Defensa', nombre: 'Escudo Deku', precioRupias: 40, icono: '🛡️', desc: 'Escudo de madera resistente del Bosque Kokiri.', extras: ['Material: Corteza del Árbol Deku', 'Peso ultraligero para maniobras rápidas'] },
        { id: 4, pasillo: 'Armas y Defensa', nombre: 'Espada Kokiri', precioRupias: 80, icono: '🗡️', desc: 'Hoja equilibrada para los primeros retos del bosque.', extras: ['Hoja templada de corto alcance', 'Empuñadura ergonómica forrada'] },
        { id: 16, pasillo: 'Armas y Defensa', nombre: 'Bumerán de Madera', precioRupias: 95, icono: '🪃', desc: 'Regresa a tus manos tras aturdir objetivos a distancia.', extras: ['Trayectoria curva de retorno', 'Tallado aerodinámico en madera'] },
        { id: 17, pasillo: 'Armas y Defensa', nombre: 'Arco del Bosque', precioRupias: 130, icono: '🏹', desc: 'Arco ligero tallado con madera flexible del bosque.', extras: ['Tensión media de largo alcance', 'Cuerda trenzada de alta resistencia'] },
        { id: 25, pasillo: 'Armas y Defensa', nombre: 'Resortera del Bosque', precioRupias: 50, icono: '🎯', desc: 'Lanzador clásico para semillas y piedras pequeñas.', extras: ['Horquilla de madera curada', 'Disparo silencioso y preciso'] },
        { id: 26, pasillo: 'Armas y Defensa', nombre: 'Flechas de Madera', precioRupias: 35, icono: '➶', desc: 'Paquete de flechas emplumadas para arco.', extras: ['Paquete con 10 unidades', 'Plumas estabilizadoras naturales'] },
        { id: 27, pasillo: 'Armas y Defensa', nombre: 'Botas de Hierro', precioRupias: 145, icono: '🥾', desc: 'Calzado pesado para resistir vientos o caminar bajo el agua.', extras: ['Suela de hierro macizo', 'Estabilidad contra corrientes fuertes'] },
        { id: 50, pasillo: 'Armas y Defensa', nombre: 'Espada Bigoron', precioRupias: 380, icono: '🗡️', desc: 'Enorme espada forjada por el maestro Bigoron con alcance colosal.', extras: ['Forja artesanal de la Montaña de la Muerte', 'Hoja de doble mano de máximo alcance'] },

        { id: 2, pasillo: 'Salud y Pociones', nombre: 'Contenedor de Corazón', precioRupias: 100, icono: '❤️', desc: 'Aumenta tu vitalidad máxima.', extras: ['Incrementa +1 corazón completo', 'Efecto sonoro especial al añadir'] },
        { id: 3, pasillo: 'Salud y Pociones', nombre: 'Semillas Deku', precioRupias: 20, icono: '🌱', desc: 'Munición natural para resortera.', extras: ['Bolsa con 10 semillas seleccionadas', 'Generan destello al impacto'] },
        { id: 18, pasillo: 'Salud y Pociones', nombre: 'Poción Roja', precioRupias: 55, icono: '🥤', desc: 'Bebida clásica que recupera energía vital.', extras: ['Recuperación rápida de vitalidad', 'Envase reutilizable de cristal'] },
        { id: 28, pasillo: 'Salud y Pociones', nombre: 'Manzana del Bosque', precioRupias: 15, icono: '🍎', desc: 'Fruta fresca recolectada cerca del árbol Deku.', extras: ['Cosecha orgánica del día', 'Snack ligero de viaje'] },
        { id: 29, pasillo: 'Salud y Pociones', nombre: 'Sopa Nutritiva', precioRupias: 75, icono: '🍲', desc: 'Caldo caliente preparado con hierbas del bosque.', extras: ['Receta tradicional con hierbas', 'Porción doble reconfortante'] },

        { id: 30, pasillo: 'Magia y Reliquias', nombre: 'Gancho de Escalada', precioRupias: 170, icono: '🪝', desc: 'Cadena con garfio para alcanzar puntos elevados.', extras: ['Cadena retráctil de acero', 'Punta de anclaje firme'] },
        { id: 31, pasillo: 'Magia y Reliquias', nombre: 'Brújula del Explorador', precioRupias: 85, icono: '🧭', desc: 'Señala la dirección de salas y cofres cercanos.', extras: ['Aguja imantada de precisión', 'Carcasa de latón pulido'] },
        { id: 51, pasillo: 'Magia y Reliquias', nombre: 'Máscara de la Suprema Deidad', precioRupias: 480, icono: '🎭', desc: 'Máscara mística de poder abrumador vinculada a Termina.', extras: ['Reliquia ancestral de poder legendario', 'Acabado ceremonial tallado a mano'] },

        { id: 32, pasillo: 'Bosque y Música', nombre: 'Gorro Kokiri', precioRupias: 65, icono: '🧢', desc: 'Gorro verde característico de los habitantes del bosque.', extras: ['Tejido transpirable color esmeralda', 'Talla ajustable cómoda'] },
        { id: 33, pasillo: 'Bosque y Música', nombre: 'Polvo de Hada', precioRupias: 70, icono: '✨', desc: 'Polvo brillante que reacciona con objetos mágicos.', extras: ['Frasco sellado con corcho', 'Luminiscencia verde natural'] },

        { id: 13, pasillo: 'Bolsitas de Rupias', nombre: 'Bolsita de Rupias', precioRupias: 60, icono: '💰', desc: 'Aumenta tus fondos y suma +150 Rupias a tu bolsa al completar la compra.', extras: ['Bonificación neta de +150 Rupias', 'Cierre con cordón reforzado'] },
        { id: 34, pasillo: 'Bolsitas de Rupias', nombre: 'Bolsita de Rupias Mediana', precioRupias: 110, icono: '👛', desc: 'Bolsa reforzada que suma +300 Rupias al finalizar tu compra.', extras: ['Bonificación neta de +300 Rupias', 'Cuero curtido de alta capacidad'] }
      ]
    },
    hyrule: {
      titulo: 'Mercado Real — Reliquias de la Princesa Zelda',
      cofre: { nombre: 'Cofre Real Misterioso', icono: '👑', pasillo: 'Magia y Reliquias' },
      productos: [
        { id: 19, pasillo: 'Armas y Defensa', nombre: 'Escudo Hyliano', precioRupias: 320, icono: '🛡️', desc: 'Escudo legendario con emblema de Hyrule.', extras: ['Aleación metálica de alta resistencia', 'Emblema real grabado'] },
        { id: 20, pasillo: 'Armas y Defensa', nombre: 'Bombas del Bosque', precioRupias: 110, icono: '💣', desc: 'Cargas explosivas para abrir pasos bloqueados.', extras: ['Mecha temporizada segura', 'Carcasa reforzada de pólvora'] },
        { id: 35, pasillo: 'Armas y Defensa', nombre: 'Espada Maestra (Réplica Real)', precioRupias: 550, icono: '⚔️', desc: 'Hoja ceremonial exhibida en los salones de Hyrule.', extras: ['Acabado plateado de exhibición', 'Guarda azul con insignia real'] },
        { id: 36, pasillo: 'Armas y Defensa', nombre: 'Flechas de Luz', precioRupias: 240, icono: '🏹', desc: 'Flechas cargadas con resplandor sagrado.', extras: ['Punta cristalina luminosa', 'Estuche ceremonial incluido'] },

        { id: 21, pasillo: 'Salud y Pociones', nombre: 'Hada en Botella', precioRupias: 160, icono: '🧚', desc: 'Hada luminosa guardada en frasco de cristal.', extras: ['Frasco ventilado reutilizable', 'Aura restauradora inmediata'] },
        { id: 6, pasillo: 'Salud y Pociones', nombre: 'Poción Azul Real', precioRupias: 120, icono: '🧪', desc: 'Restaura salud y energía mágica.', extras: ['Fórmula doble de vitalidad y magia', 'Elaboración de la botica real'] },
        { id: 37, pasillo: 'Salud y Pociones', nombre: 'Poción Verde Mágica', precioRupias: 95, icono: '🧴', desc: 'Concentrado herbal para recuperar energía mágica.', extras: ['Extracto concentrado de hierbas', 'Aroma fresco mentolado'] },
        { id: 38, pasillo: 'Salud y Pociones', nombre: 'Leche Lon Lon', precioRupias: 65, icono: '🥛', desc: 'Leche cremosa del rancho que restaura vitalidad.', extras: ['Botella sellada del Rancho Lon Lon', 'Rica en nutrientes'] },

        { id: 5, pasillo: 'Magia y Reliquias', nombre: 'Cristal de Sabiduría', precioRupias: 250, icono: '💎', desc: 'Gema luminosa de la corte de Hyrule.', extras: ['Tallado facetado azul zafiro', 'Certificado de autenticidad real'] },
        { id: 7, pasillo: 'Magia y Reliquias', nombre: 'Pergamino del Tiempo', precioRupias: 180, icono: '📜', desc: 'Notas antiguas sobre la historia de Hyrule.', extras: ['Manuscrito ilustrado a tinta', 'Estuche cilíndrico protector'] },
        { id: 8, pasillo: 'Magia y Reliquias', nombre: 'Túnica de la Corte', precioRupias: 220, icono: '👘', desc: 'Prenda ceremonial con bordados dorados.', extras: ['Tela fina con hilo dorado', 'Corte ceremonial elegante'] },
        { id: 22, pasillo: 'Magia y Reliquias', nombre: 'Lupa de la Verdad', precioRupias: 290, icono: '🔎', desc: 'Revela pistas y secretos ocultos a simple vista.', extras: ['Lente óptico encantado', 'Marco ornamentado antiguo'] },
        { id: 39, pasillo: 'Magia y Reliquias', nombre: 'Cetro Real de Hyrule', precioRupias: 420, icono: '🪄', desc: 'Cetro ceremonial adornado con zafiros y oro.', extras: ['Baño dorado con incrustaciones', 'Pieza oficial de la corte'] },
        { id: 40, pasillo: 'Magia y Reliquias', nombre: 'Fragmento de Trifuerza (Ornamento)', precioRupias: 600, icono: '🔺', desc: 'Reliquia dorada simbólica de sabiduría y poder.', extras: ['Acabado dorado espejo', 'Base de exhibición incluida'] },
        { id: 52, pasillo: 'Magia y Reliquias', nombre: 'Máscara de la Suprema Deidad', precioRupias: 480, icono: '🎭', desc: 'Máscara mística de poder abrumador vinculada a Termina.', extras: ['Reliquia ancestral de poder legendario', 'Acabado ceremonial tallado a mano'] },

        { id: 41, pasillo: 'Bosque y Música', nombre: 'Arpa de la Diosa', precioRupias: 340, icono: '🎸', desc: 'Instrumento de cuerdas finas asociado a melodías antiguas.', extras: ['Cuerdas afinadas de brillo dorado', 'Caja acústica tallada'] },

        { id: 14, pasillo: 'Bolsitas de Rupias', nombre: 'Bolsita de Rupias Real', precioRupias: 60, icono: '💰', desc: 'Bolsa bordada que suma +150 Rupias a tu saldo al finalizar la compra.', extras: ['Bonificación neta de +150 Rupias', 'Bordado con el escudo real'] },
        { id: 42, pasillo: 'Bolsitas de Rupias', nombre: 'Cofre de Rupias del Castillo', precioRupias: 200, icono: '🏦', desc: 'Reserva real que suma +600 Rupias al completar tu compra.', extras: ['Bonificación neta de +600 Rupias', 'Cofre metálico con cerradura'] }
      ]
    },
    bosque: {
      titulo: 'Puesto del Bosque — Melodías de Saria',
      cofre: { nombre: 'Cofre del Bosque Misterioso', icono: '🌿', pasillo: 'Bosque y Música' },
      productos: [
        { id: 43, pasillo: 'Armas y Defensa', nombre: 'Daga del Bosque', precioRupias: 75, icono: '🗡️', desc: 'Hoja corta y ligera para defensa rápida entre árboles.', extras: ['Hoja ágil de corto alcance', 'Empuñadura de madera tallada'] },
        { id: 44, pasillo: 'Armas y Defensa', nombre: 'Escudo de Hojas', precioRupias: 55, icono: '🍃', desc: 'Escudo natural trenzado con fibras resistentes.', extras: ['Trenzado vegetal ligero', 'Barniz protector contra humedad'] },

        { id: 23, pasillo: 'Salud y Pociones', nombre: 'Hada del Bosque', precioRupias: 140, icono: '✨', desc: 'Pequeño espíritu del bosque que acompaña en el viaje.', extras: ['Destello verde reconfortante', 'Compañía amistosa en ruta'] },
        { id: 45, pasillo: 'Salud y Pociones', nombre: 'Baya Silvestre', precioRupias: 25, icono: '🫐', desc: 'Bayas dulces recogidas en senderos soleados.', extras: ['Racimo fresco recién cortado', 'Sabor dulce natural'] },
        { id: 46, pasillo: 'Salud y Pociones', nombre: 'Infusión de Hoja Deku', precioRupias: 60, icono: '🍵', desc: 'Bebida herbal tibia que relaja tras explorar.', extras: ['Mezcla aromática de hojas', 'Termo artesanal incluido'] },

        { id: 47, pasillo: 'Magia y Reliquias', nombre: 'Piedra Lunar del Bosque', precioRupias: 190, icono: '🌕', desc: 'Piedra pálida que brilla suavemente bajo la luna.', extras: ['Luminiscencia nocturna natural', 'Mineral raro de los claros'] },
        { id: 48, pasillo: 'Magia y Reliquias', nombre: 'Semilla Mágica de Brotes', precioRupias: 135, icono: '🌰', desc: 'Semilla especial para cultivar plantas en tierra fértil.', extras: ['Germinación rápida garantizada', 'Ideal para jardines del bosque'] },

        { id: 9, pasillo: 'Bosque y Música', nombre: 'Ocarina del Bosque', precioRupias: 150, icono: '🎶', desc: 'Instrumento armónico de los Bosques Perdidos.', extras: ['Afinación cálida artesanal', 'Incluye cordón para cuello'] },
        { id: 10, pasillo: 'Bosque y Música', nombre: 'Flor del Alba', precioRupias: 50, icono: '🌸', desc: 'Flor aromática que florece en la quietud del bosque.', extras: ['Fragancia suave duradera', 'Maceta pequeña de barro'] },
        { id: 11, pasillo: 'Bosque y Música', nombre: 'Amuleto de Saria', precioRupias: 200, icono: '📿', desc: 'Recuerdo de amistad del bosque.', extras: ['Colgante trenzado a mano', 'Símbolo de amistad del bosque'] },
        { id: 12, pasillo: 'Bosque y Música', nombre: 'Linterna de Hada', precioRupias: 90, icono: '🏮', desc: 'Ilumina senderos cubiertos de niebla.', extras: ['Luz cálida continua', 'Asa metálica portátil'] },
        { id: 24, pasillo: 'Bosque y Música', nombre: 'Flauta del Viento', precioRupias: 125, icono: '🪈', desc: 'Entona melodías ligeras que acompañan la brisa.', extras: ['Bambú curado ligero', 'Sonido cristalino agudo'] },
        { id: 49, pasillo: 'Bosque y Música', nombre: 'Partitura de Saria', precioRupias: 85, icono: '🎼', desc: 'Notas musicales para recordar la canción del bosque.', extras: ['Notación clara paso a paso', 'Papel pergamino resistente'] },

        { id: 15, pasillo: 'Bolsitas de Rupias', nombre: 'Bolsita de Rupias del Bosque', precioRupias: 60, icono: '💰', desc: 'Bolsa tejida con hojas que suma +150 Rupias al completar tu compra.', extras: ['Bonificación neta de +150 Rupias', 'Tejido artesanal ecológico'] }
      ]
    }
  };

  // ==========================
  // 3. ESTADO Y REFERENCIAS DOM
  // ==========================
  let usuarios = [];
  let usuarioActivo = null;
  let tiendaActual = 'kokiri';
  let pasilloActual = 'todos';
  let saldoActual = 250;
  let ultimoCofreClave = 'kokiri';
  let carrito = [];
  let productoSeleccionadoDetalles = null;

  const pantallaAuth = document.getElementById('pantallaAuth');
  const appTienda = document.getElementById('appTienda');
  const tabLogin = document.getElementById('tabLogin');
  const tabRegistro = document.getElementById('tabRegistro');
  const formLogin = document.getElementById('formLogin');
  const formRegistro = document.getElementById('formRegistro');
  const mensajeAuth = document.getElementById('mensajeAuth');
  const mensajeRegistro = document.getElementById('mensajeRegistro');

  const btnNavInventario = document.getElementById('btnNavInventario');
  const btnNavContacto = document.getElementById('btnNavContacto');
  const vistaInventario = document.getElementById('vistaInventario');
  const vistaContacto = document.getElementById('vistaContacto');

  const formContacto = document.getElementById('formContacto');
  const contactoNombre = document.getElementById('contactoNombre');
  const contactoEmail = document.getElementById('contactoEmail');
  const contactoProducto = document.getElementById('contactoProducto');
  const contactoMensaje = document.getElementById('contactoMensaje');
  const mensajeContacto = document.getElementById('mensajeContacto');
  const btnVolverInventario = document.getElementById('btnVolverInventario');

  const infoUsuarioActivo = document.getElementById('infoUsuarioActivo');
  const saldoRupiasEl = document.getElementById('saldoRupias');
  const selectorTienda = document.getElementById('selectorTienda');
  const selectorPasillo = document.getElementById('selectorPasillo');
  const insigniaPersonaje = document.getElementById('insigniaPersonaje');
  const tituloTiendaActual = document.getElementById('tituloTiendaActual');
  const catalogoPorPasillos = document.getElementById('catalogoPorPasillos');
  const btnCerrarSesion = document.getElementById('btnCerrarSesion');
  const inputBuscador = document.getElementById('inputBuscador');
  const btnBuscar = document.getElementById('btnBuscar');

  const btnVerCarrito = document.getElementById('btnVerCarrito');
  const modalCarrito = document.getElementById('modalCarrito');
  const cerrarCarrito = document.getElementById('cerrarCarrito');
  const listaCarritoItems = document.getElementById('listaCarritoItems');
  const totalArticulos = document.getElementById('totalArticulos');
  const totalRupias = document.getElementById('totalRupias');
  const mensajeCompra = document.getElementById('mensajeCompra');
  const btnFinalizarCompra = document.getElementById('btnFinalizarCompra');
  const btnVaciarCarrito = document.getElementById('btnVaciarCarrito');

  const modalDetalles = document.getElementById('modalDetalles');
  const cerrarDetalles = document.getElementById('cerrarDetalles');
  const tituloModal = document.getElementById('tituloModal');
  const pasilloModal = document.getElementById('pasilloModal');
  const descripcionModal = document.getElementById('descripcionModal');
  const listaCaracteristicas = document.getElementById('listaCaracteristicas');
  const btnSolicitarInfoProducto = document.getElementById('btnSolicitarInfoProducto');

  const modalCofre = document.getElementById('modalCofre');
  const cerrarCofre = document.getElementById('cerrarCofre');
  const tituloCofre = document.getElementById('tituloCofre');
  const iconoPremioCofre = document.getElementById('iconoPremioCofre');
  const textoPremioCofre = document.getElementById('textoPremioCofre');
  const detallePremioCofre = document.getElementById('detallePremioCofre');
  const btnAbrirOtroCofre = document.getElementById('btnAbrirOtroCofre');

  async function inicializarUsuarios() {
    try {
      const existentesIDB = await obtenerTodosUsuariosIDB();
      if (existentesIDB.length > 0 && existentesIDB[0].passwordHash) {
        return existentesIDB;
      }
      const baseEncriptada = await crearUsuariosBaseEncriptados();
      for (const u of baseEncriptada) {
        await guardarUsuarioIDB(u);
      }
      return baseEncriptada;
    } catch (err) {
      console.error('Error al inicializar IndexedDB:', err);
      return await crearUsuariosBaseEncriptados();
    }
  }

  // ==========================
  // 4. NAVEGACIÓN INVENTARIO / CONTACTO
  // ==========================
  function mostrarVistaPrincipal(vista, prodParaContacto = null) {
    const esInventario = vista === 'inventario';
    if (vistaInventario) vistaInventario.classList.toggle('oculto', !esInventario);
    if (vistaContacto) vistaContacto.classList.toggle('oculto', esInventario);
    if (btnNavInventario) btnNavInventario.classList.toggle('active', esInventario);
    if (btnNavContacto) btnNavContacto.classList.toggle('active', !esInventario);

    if (!esInventario) {
      if (mensajeContacto) {
        mensajeContacto.textContent = '';
        mensajeContacto.classList.remove('exito');
      }
      if (usuarioActivo) {
        if (contactoNombre && !contactoNombre.value) contactoNombre.value = usuarioActivo.nombre || '';
        if (contactoEmail && !contactoEmail.value && usuarioActivo.correo) {
          contactoEmail.value = usuarioActivo.correo;
        }
      }
      if (prodParaContacto) {
        if (contactoProducto) {
          contactoProducto.value = `${prodParaContacto.nombre} (${prodParaContacto.precioRupias} Rupias)`;
        }
        if (contactoMensaje) {
          contactoMensaje.value = `Hola, me gustaría recibir más información y disponibilidad sobre el artículo "${prodParaContacto.nombre}" del pasillo "${prodParaContacto.pasillo}" (${prodParaContacto.precioRupias} Rupias).`;
        }
      }
    }
  }

  if (btnNavInventario) {
    btnNavInventario.addEventListener('click', () => mostrarVistaPrincipal('inventario'));
  }

  if (btnNavContacto) {
    btnNavContacto.addEventListener('click', () => mostrarVistaPrincipal('contacto'));
  }

  if (btnVolverInventario) {
    btnVolverInventario.addEventListener('click', () => mostrarVistaPrincipal('inventario'));
  }

  if (btnSolicitarInfoProducto) {
    btnSolicitarInfoProducto.addEventListener('click', () => {
      if (modalDetalles) modalDetalles.style.display = 'none';
      mostrarVistaPrincipal('contacto', productoSeleccionadoDetalles);
    });
  }

  if (formContacto) {
    formContacto.addEventListener('submit', (e) => {
      e.preventDefault();
      const nombre = contactoNombre ? contactoNombre.value.trim() : '';
      const email = contactoEmail ? contactoEmail.value.trim() : '';
      const mensaje = contactoMensaje ? contactoMensaje.value.trim() : '';

      mensajeContacto.classList.remove('exito');

      if (!nombre || !email || !mensaje) {
        mensajeContacto.textContent = 'Todos los campos obligatorios deben completarse.';
        return;
      }

      const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      if (!emailValido) {
        mensajeContacto.textContent = 'Por favor ingresa un correo electrónico válido.';
        return;
      }

      mensajeContacto.classList.add('exito');
      mensajeContacto.textContent = '✅ Solicitud enviada correctamente. Nos pondremos en contacto contigo pronto.';
      if (contactoProducto) contactoProducto.value = '';
      if (contactoMensaje) contactoMensaje.value = '';
    });
  }

  // ==========================
  // 5. RUPIAS Y AUTENTICACIÓN (INDEXEDDB)
  // ==========================
  function obtenerSaldoGuardado(identificador, defaultRupias) {
    try {
      const mapa = JSON.parse(localStorage.getItem(STORAGE_RUPIAS)) || {};
      return typeof mapa[identificador] === 'number' ? mapa[identificador] : defaultRupias;
    } catch {
      return defaultRupias;
    }
  }

  function guardarSaldo(identificador, monto) {
    try {
      const mapa = JSON.parse(localStorage.getItem(STORAGE_RUPIAS)) || {};
      mapa[identificador] = monto;
      localStorage.setItem(STORAGE_RUPIAS, JSON.stringify(mapa));
    } catch (err) {
      console.error('No se pudo guardar el saldo de rupias:', err);
    }
  }

  function actualizarSaldoUI() {
    if (saldoRupiasEl) {
      saldoRupiasEl.textContent = `💰 ${saldoActual} Rupias`;
    }
    if (usuarioActivo) {
      guardarSaldo(usuarioActivo.usuario, saldoActual);
    }
  }

  function mostrarPestana(modo) {
    const esLogin = modo === 'login';
    tabLogin.classList.toggle('active', esLogin);
    tabRegistro.classList.toggle('active', !esLogin);
    formLogin.classList.toggle('oculto', !esLogin);
    formRegistro.classList.toggle('oculto', esLogin);
    mensajeAuth.textContent = '';
    mensajeRegistro.textContent = '';
    mensajeRegistro.classList.remove('exito');
  }

  tabLogin.addEventListener('click', () => mostrarPestana('login'));
  tabRegistro.addEventListener('click', () => mostrarPestana('registro'));

  formLogin.addEventListener('submit', async (e) => {
    e.preventDefault();
    const identificador = document.getElementById('loginUsuario').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;

    if (!identificador || !password) {
      mensajeAuth.textContent = 'Todos los campos son obligatorios.';
      return;
    }

    try {
      usuarios = await obtenerTodosUsuariosIDB();
    } catch (err) {
      console.error('Error al consultar IndexedDB en login:', err);
    }

    const hashIngresado = await encriptarPassword(password);

    const encontrado = usuarios.find(
      (u) =>
        (u.usuario.toLowerCase() === identificador ||
          (u.correo && u.correo.toLowerCase() === identificador)) &&
        u.passwordHash === hashIngresado
    );

    if (!encontrado) {
      mensajeAuth.textContent = 'Usuario o contraseña incorrecta, Por favor seleccione el usuario correcto';
      return;
    }

    mensajeAuth.textContent = '';
    iniciarSesion(encontrado);
  });

  formRegistro.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombreUsuario = document.getElementById('regUsuario').value.trim();
    const correo = document.getElementById('regCorreo').value.trim();
    const password = document.getElementById('regPassword').value;
    const confirmar = document.getElementById('regConfirmar').value;

    mensajeRegistro.classList.remove('exito');

    if (!nombreUsuario || !correo || !password || !confirmar) {
      mensajeRegistro.textContent = 'Todos los campos son obligatorios.';
      return;
    }

    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo);
    if (!emailValido) {
      mensajeRegistro.textContent = 'Ingresa un correo electrónico válido.';
      return;
    }

    try {
      usuarios = await obtenerTodosUsuariosIDB();
    } catch (err) {
      console.error('Error al consultar IndexedDB en registro:', err);
    }

    const existe = usuarios.some(
      (u) =>
        u.usuario.toLowerCase() === nombreUsuario.toLowerCase() ||
        (u.correo && u.correo.toLowerCase() === correo.toLowerCase())
    );

    if (existe) {
      mensajeRegistro.textContent = 'Ese usuario o correo ya está registrado.';
      return;
    }

    if (password.length < 4) {
      mensajeRegistro.textContent = 'La contraseña debe tener al menos 4 caracteres.';
      return;
    }

    if (password !== confirmar) {
      mensajeRegistro.textContent = 'Las contraseñas no coinciden.';
      return;
    }

    const passwordHash = await encriptarPassword(password);

    const nuevoUsuario = {
      nombre: nombreUsuario,
      usuario: nombreUsuario,
      correo,
      passwordHash,
      tienda: 'kokiri',
      rupias: 250
    };

    try {
      await guardarUsuarioIDB(nuevoUsuario);
      usuarios = await obtenerTodosUsuariosIDB();
    } catch (err) {
      console.error('No se pudo guardar usuario en IndexedDB:', err);
      mensajeRegistro.textContent = 'Ocurrió un error al guardar en IndexedDB.';
      return;
    }

    formRegistro.reset();
    mostrarPestana('login');
    document.getElementById('loginUsuario').value = correo;
    mensajeAuth.classList.add('exito');
    mensajeAuth.textContent = 'Registro exitoso. Inicia sesión con tu cuenta.';
    mostrarToast('Registro exitoso', 'exito');
  });

  function iniciarSesion(user) {
    usuarioActivo = user;
    tiendaActual = TIENDAS_INFO[user.tienda] ? user.tienda : 'kokiri';
    pasilloActual = 'todos';
    const baseRupias = typeof user.rupias === 'number' ? user.rupias : 250;
    saldoActual = obtenerSaldoGuardado(user.usuario, baseRupias);
    try {
      localStorage.setItem(STORAGE_SESION, JSON.stringify(user));
    } catch (err) {
      console.error('No se pudo guardar sesión:', err);
    }

    reproducirSonidoCofre();

    pantallaAuth.classList.add('oculto');
    appTienda.classList.remove('oculto');
    if (infoUsuarioActivo) infoUsuarioActivo.textContent = `Personaje: ${user.nombre}`;
    actualizarSaldoUI();
    if (selectorTienda) selectorTienda.value = tiendaActual;
    if (selectorPasillo) selectorPasillo.value = 'todos';
    if (inputBuscador) inputBuscador.value = '';
    mostrarVistaPrincipal('inventario');
    renderizarProductos();
  }

  btnCerrarSesion.addEventListener('click', () => {
    usuarioActivo = null;
    carrito = [];
    pasilloActual = 'todos';
    if (inputBuscador) inputBuscador.value = '';
    if (selectorPasillo) selectorPasillo.value = 'todos';
    actualizarInterfazCarrito();
    try {
      localStorage.removeItem(STORAGE_SESION);
    } catch (err) {
      console.error('No se pudo limpiar sesión:', err);
    }
    formLogin.reset();
    mensajeAuth.textContent = '';
    mensajeAuth.classList.remove('exito');
    appTienda.classList.add('oculto');
    pantallaAuth.classList.remove('oculto');
    mostrarPestana('login');
  });

  // ==========================
  // 6. CATÁLOGO, COFRES Y CARRITO
  // ==========================
  if (selectorTienda) {
    selectorTienda.addEventListener('change', (e) => {
      tiendaActual = e.target.value;
      if (inputBuscador) inputBuscador.value = '';
      mostrarVistaPrincipal('inventario');
      renderizarProductos();
    });
  }

  if (selectorPasillo) {
    selectorPasillo.addEventListener('change', (e) => {
      pasilloActual = e.target.value;
      renderizarProductos();
    });
  }

  function obtenerTiendasActivas() {
    if (tiendaActual === 'todas') {
      return Object.keys(TIENDAS_INFO);
    }
    return TIENDAS_INFO[tiendaActual] ? [tiendaActual] : ['kokiri'];
  }

  function obtenerProductosVisibles() {
    const termino = (inputBuscador ? inputBuscador.value : '').trim().toLowerCase();
    const claves = obtenerTiendasActivas();

    const base = claves.flatMap((clave) => {
      const tiendaObj = TIENDAS_INFO[clave];
      if (!tiendaObj || !Array.isArray(tiendaObj.productos)) return [];
      return tiendaObj.productos.map((p) => ({
        ...p,
        _tiendaTitulo: tiendaObj.titulo,
        _tiendaClave: clave
      }));
    });

    return base.filter((p) => {
      const coincidePasillo = pasilloActual === 'todos' || p.pasillo === pasilloActual;
      const coincideTexto =
        !termino ||
        p.nombre.toLowerCase().includes(termino) ||
        p.desc.toLowerCase().includes(termino) ||
        p.pasillo.toLowerCase().includes(termino);
      return coincidePasillo && coincideTexto;
    });
  }

  function abrirCofreAleatorio(claveTienda) {
    const tiendaValida = TIENDAS_INFO[claveTienda] ? claveTienda : 'kokiri';
    ultimoCofreClave = tiendaValida;
    const infoCofre = TIENDAS_INFO[tiendaValida].cofre;

    if (saldoActual < PRECIO_COFRE) {
      if (tituloCofre) tituloCofre.textContent = infoCofre.nombre;
      if (iconoPremioCofre) iconoPremioCofre.textContent = '💸';
      if (textoPremioCofre) textoPremioCofre.textContent = 'Rupias insuficientes';
      if (detallePremioCofre) {
        detallePremioCofre.textContent = `Necesitas ${PRECIO_COFRE} Rupias para abrir este cofre y tienes ${saldoActual}.`;
      }
      if (modalCofre) modalCofre.style.display = 'flex';
      return;
    }

    const premio = PREMIOS_COFRE[Math.floor(Math.random() * PREMIOS_COFRE.length)];
    saldoActual = Math.max(0, saldoActual - PRECIO_COFRE + premio.bonusRupias);
    actualizarSaldoUI();

    if (premio.esCorazon) {
      sonidoCorazon.currentTime = 0;
      sonidoCorazon.play().catch((err) => console.error('Error al reproducir Corazon.mp3:', err));
    }

    if (tituloCofre) tituloCofre.textContent = `${infoCofre.icono} ${infoCofre.nombre}`;
    if (iconoPremioCofre) iconoPremioCofre.textContent = premio.icono;
    if (textoPremioCofre) textoPremioCofre.textContent = premio.titulo;
    if (detallePremioCofre) {
      detallePremioCofre.textContent = `${premio.detalle} (Costo: ${PRECIO_COFRE} R · Saldo actual: ${saldoActual} R)`;
    }
    if (modalCofre) modalCofre.style.display = 'flex';
  }

  function crearTarjetaCofre(claveTienda) {
    const infoCofre = TIENDAS_INFO[claveTienda].cofre;
    const tarjeta = document.createElement('article');
    tarjeta.className = 'tarjeta-producto';
    tarjeta.innerHTML = `
      <div class="imagen-box">${infoCofre.icono}</div>
      <h3>${infoCofre.nombre}</h3>
      <p class="precio">${PRECIO_COFRE} Rupias (Sorpresa)</p>
      <button type="button" class="btn-cofre">Abrir Cofre Aleatorio</button>
    `;

    tarjeta.querySelector('.btn-cofre').addEventListener('click', () => {
      abrirCofreAleatorio(claveTienda);
    });

    return tarjeta;
  }

  function agregarAlCarrito(prod) {
    if (prod.nombre === 'Contenedor de Corazón') {
      sonidoCorazon.currentTime = 0;
      sonidoCorazon.play().catch((err) => console.error('Error al reproducir Corazon.mp3:', err));
    }

    if (mensajeCompra) mensajeCompra.textContent = '';

    const existente = carrito.find((item) => item.id === prod.id);
    if (existente) {
      existente.cantidad += 1;
    } else {
      carrito.push({
        id: prod.id,
        nombre: prod.nombre,
        precioRupias: prod.precioRupias,
        cantidad: 1
      });
    }
    actualizarInterfazCarrito();
  }

  function cambiarCantidad(id, delta) {
    const idx = carrito.findIndex((item) => item.id === id);
    if (idx === -1) return;

    const nuevaCantidad = carrito[idx].cantidad + delta;
    if (nuevaCantidad <= 0) {
      carrito.splice(idx, 1);
    } else {
      carrito[idx].cantidad = nuevaCantidad;
    }
    actualizarInterfazCarrito();
  }

  function crearTarjetaProducto(prod) {
    const tarjeta = document.createElement('article');
    tarjeta.className = 'tarjeta-producto';
    tarjeta.innerHTML = `
      <div class="imagen-box">${prod.icono}</div>
      <h3>${prod.nombre}</h3>
      <p class="precio">${prod.precioRupias} Rupias</p>
      <div class="botones-tarjeta">
        <button type="button" class="btn-detalles">Ver detalles</button>
        <button type="button" class="btn-comprar">Comprar</button>
      </div>
    `;

    tarjeta.querySelector('.btn-comprar').addEventListener('click', () => {
      agregarAlCarrito(prod);
    });

    tarjeta.querySelector('.btn-detalles').addEventListener('click', () => {
      productoSeleccionadoDetalles = prod;
      const caracteristicasCompletas = asegurarOchoCaracteristicas(
        prod,
        prod._tiendaTitulo || 'Tienda Kokiri'
      );

      if (tituloModal) tituloModal.textContent = `Detalles de: ${prod.nombre}`;
      if (pasilloModal) pasilloModal.textContent = `Pasillo: ${prod.pasillo}`;
      if (descripcionModal) descripcionModal.textContent = prod.desc;
      if (listaCaracteristicas) {
        listaCaracteristicas.innerHTML = '';
        caracteristicasCompletas.forEach((item) => {
          const li = document.createElement('li');
          li.textContent = item;
          listaCaracteristicas.appendChild(li);
        });
      }
      if (modalDetalles) modalDetalles.style.display = 'flex';
    });

    return tarjeta;
  }

  function renderizarProductos() {
    if (!catalogoPorPasillos) return;

    if (insigniaPersonaje) {
      insigniaPersonaje.textContent = INSIGNIAS_TIENDA[tiendaActual] || '🗡️ Link';
    }

    if (tituloTiendaActual) {
      if (tiendaActual === 'todas') {
        tituloTiendaActual.textContent = 'Todas las Tiendas — Pasillos de Hyrule y el Bosque';
      } else {
        tituloTiendaActual.textContent = TIENDAS_INFO[tiendaActual]?.titulo || 'Catálogo';
      }
    }

    const lista = obtenerProductosVisibles();
    catalogoPorPasillos.innerHTML = '';

    const clavesTiendasActivas = obtenerTiendasActivas();
    const pasillosARenderizar =
      pasilloActual === 'todos' ? ORDEN_PASILLOS : [pasilloActual];

    let renderizoAlgo = false;

    pasillosARenderizar.forEach((nombrePasillo) => {
      const itemsPasillo = lista.filter((p) => p.pasillo === nombrePasillo);
      const cofresEnPasillo = clavesTiendasActivas.filter(
        (clave) => TIENDAS_INFO[clave]?.cofre?.pasillo === nombrePasillo
      );

      if (itemsPasillo.length === 0 && cofresEnPasillo.length === 0) return;
      renderizoAlgo = true;

      const seccion = document.createElement('section');
      seccion.className = 'seccion-pasillo';

      const encabezado = document.createElement('h3');
      encabezado.className = 'titulo-pasillo';
      encabezado.textContent = `Pasillo: ${nombrePasillo} (${itemsPasillo.length + cofresEnPasillo.length})`;

      const grid = document.createElement('div');
      grid.className = 'grid-productos';

      itemsPasillo.forEach((prod) => {
        grid.appendChild(crearTarjetaProducto(prod));
      });

      cofresEnPasillo.forEach((clave) => {
        grid.appendChild(crearTarjetaCofre(clave));
      });

      seccion.appendChild(encabezado);
      seccion.appendChild(grid);
      catalogoPorPasillos.appendChild(seccion);
    });

    if (!renderizoAlgo) {
      catalogoPorPasillos.innerHTML = '<p>No se encontraron productos en ese pasillo o búsqueda.</p>';
    }
  }

  if (inputBuscador) {
    inputBuscador.addEventListener('input', () => {
      mostrarVistaPrincipal('inventario');
      renderizarProductos();
    });
  }
  if (btnBuscar) {
    btnBuscar.addEventListener('click', () => {
      mostrarVistaPrincipal('inventario');
      renderizarProductos();
    });
  }

  function actualizarInterfazCarrito() {
    const cantidadTotal = carrito.reduce((acc, item) => acc + item.cantidad, 0);
    const totalCosto = carrito.reduce((acc, item) => acc + item.precioRupias * item.cantidad, 0);

    if (btnVerCarrito) btnVerCarrito.textContent = `🛒 Carrito (${cantidadTotal})`;
    if (totalArticulos) totalArticulos.textContent = cantidadTotal;
    if (totalRupias) totalRupias.textContent = `${totalCosto} Rupias`;

    if (listaCarritoItems) {
      listaCarritoItems.innerHTML = '';
      if (carrito.length === 0) {
        listaCarritoItems.innerHTML = '<li>El carrito está vacío.</li>';
      } else {
        carrito.forEach((item) => {
          const li = document.createElement('li');
          li.className = 'item-carrito';

          const info = document.createElement('span');
          info.textContent = `${item.nombre} (${item.precioRupias * item.cantidad} R)`;

          const controles = document.createElement('div');
          controles.className = 'controles-cantidad';

          const btnMenos = document.createElement('button');
          btnMenos.type = 'button';
          btnMenos.className = 'btn-cant';
          btnMenos.textContent = '−';
          btnMenos.addEventListener('click', () => cambiarCantidad(item.id, -1));

          const cantTexto = document.createElement('span');
          cantTexto.textContent = `×${item.cantidad}`;

          const btnMas = document.createElement('button');
          btnMas.type = 'button';
          btnMas.className = 'btn-cant';
          btnMas.textContent = '+';
          btnMas.addEventListener('click', () => cambiarCantidad(item.id, 1));

          controles.appendChild(btnMenos);
          controles.appendChild(cantTexto);
          controles.appendChild(btnMas);

          li.appendChild(info);
          li.appendChild(controles);
          listaCarritoItems.appendChild(li);
        });
      }
    }
  }

  if (btnFinalizarCompra) {
    btnFinalizarCompra.addEventListener('click', () => {
      if (carrito.length === 0) {
        if (mensajeCompra) {
          mensajeCompra.classList.remove('exito');
          mensajeCompra.textContent = 'Agrega al menos un producto antes de comprar.';
        }
        return;
      }

      const totalPagado = carrito.reduce((acc, item) => acc + item.precioRupias * item.cantidad, 0);
      if (totalPagado > saldoActual) {
        if (mensajeCompra) {
          mensajeCompra.classList.remove('exito');
          mensajeCompra.textContent = `No tienes suficientes rupias (tienes ${saldoActual} y necesitas ${totalPagado}).`;
        }
        return;
      }

      const bonusRupias = carrito.reduce((acc, item) => {
        if (item.nombre.includes('Cofre de Rupias')) return acc + 600 * item.cantidad;
        if (item.nombre.includes('Bolsita de Rupias Mediana')) return acc + 300 * item.cantidad;
        if (item.nombre.includes('Bolsita de Rupias')) return acc + 150 * item.cantidad;
        return acc;
      }, 0);

      saldoActual = saldoActual - totalPagado + bonusRupias;
      actualizarSaldoUI();

      const comprador = usuarioActivo ? usuarioActivo.nombre : 'Aventurero';
      carrito = [];
      actualizarInterfazCarrito();
      if (mensajeCompra) {
        mensajeCompra.classList.add('exito');
        const extraTexto = bonusRupias > 0 ? ` (+${bonusRupias} R de bonificación)` : '';
        mensajeCompra.textContent = `¡Compra completada por ${comprador}! Pagaste ${totalPagado} Rupias${extraTexto}.`;
      }
    });
  }

  if (btnVerCarrito) {
    btnVerCarrito.addEventListener('click', () => {
      if (mensajeCompra) mensajeCompra.textContent = '';
      actualizarInterfazCarrito();
      if (modalCarrito) modalCarrito.style.display = 'flex';
    });
  }

  if (cerrarCarrito) {
    cerrarCarrito.addEventListener('click', () => {
      if (modalCarrito) modalCarrito.style.display = 'none';
    });
  }

  if (btnVaciarCarrito) {
    btnVaciarCarrito.addEventListener('click', () => {
      carrito = [];
      if (mensajeCompra) mensajeCompra.textContent = '';
      actualizarInterfazCarrito();
    });
  }

  if (cerrarDetalles) {
    cerrarDetalles.addEventListener('click', () => {
      if (modalDetalles) modalDetalles.style.display = 'none';
    });
  }

  if (cerrarCofre) {
    cerrarCofre.addEventListener('click', () => {
      if (modalCofre) modalCofre.style.display = 'none';
    });
  }

  if (btnAbrirOtroCofre) {
    btnAbrirOtroCofre.addEventListener('click', () => {
      abrirCofreAleatorio(ultimoCofreClave);
    });
  }

  window.addEventListener('click', (e) => {
    if (e.target === modalDetalles) modalDetalles.style.display = 'none';
    if (e.target === modalCarrito) modalCarrito.style.display = 'none';
    if (e.target === modalCofre) modalCofre.style.display = 'none';
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (modalDetalles) modalDetalles.style.display = 'none';
      if (modalCarrito) modalCarrito.style.display = 'none';
      if (modalCofre) modalCofre.style.display = 'none';
    }
  });

  // Inicializar usuarios en IndexedDB y restaurar sesión activa si existe
  (async () => {
    usuarios = await inicializarUsuarios();
    try {
      const sesionGuardada = JSON.parse(localStorage.getItem(STORAGE_SESION));
      if (sesionGuardada && sesionGuardada.usuario) {
        const actualizado =
          usuarios.find((u) => u.usuario === sesionGuardada.usuario) || sesionGuardada;
        iniciarSesion(actualizado);
      }
    } catch {
      try {
        localStorage.removeItem(STORAGE_SESION);
      } catch {}
    }
  })();
});