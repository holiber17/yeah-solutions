(() => {
  const tour = document.querySelector('#recorrido-dz');
  const sequence = tour.closest('.dz-sequence');
  const skip = sequence.querySelector('.dz-transition-skip');
  const hero = sequence.querySelector('#arriba');
  const phone = hero.querySelector('#escena');
  const image = tour.querySelector('.dz-window img');
  const toolbar = tour.querySelector('.dz-scene-head');
  const captionLink = tour.querySelector('figcaption a');
  const staticTicket = tour.querySelector('.dz-static-ticket');
  const pause = document.querySelector('#pausa');
  const header = document.querySelector('.cabecera');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // Zona impresa, desde la marca del comprobante hasta los totales, en la
  // captura original de 1366 × 820. El pie queda fuera del foco en móvil.
  const ticket = { left: 544, top: 208, width: 278, height: 308 };
  const focus = { left: ticket.left - 5, top: ticket.top - 10, width: ticket.width + 10, height: ticket.height + 20 };
  const imageWidth = Number(image.getAttribute('width'));
  const imageHeight = Number(image.getAttribute('height'));
  tour.style.setProperty('--dz-detail-aspect', `${focus.width} / ${focus.height}`);
  tour.style.setProperty('--dz-detail-width', `${imageWidth / focus.width * 100}%`);
  tour.style.setProperty('--dz-detail-left', `${-focus.left / focus.width * 100}%`);
  tour.style.setProperty('--dz-detail-top', `${-focus.top / focus.height * 100}%`);
  let geometry;
  let frame = 0;

  function smoothStep(progress) {
    const t = Math.max(0, Math.min(1, progress));
    return t * t * (3 - 2 * t);
  }

  // El mismo recorte del WebP y la misma caja de la textura de 512 × 1075.
  const paper = { x: 534, y: 196, width: 298, height: 426 };
  const demo = document.querySelector('#demo-dz');
  let cameraDistance = 0;
  let lastFrame = 0;
  function draw(now) {
    frame = 0;
    if (!geometry) return;
    const { headerHeight, approach, travel, width, height, dx, dy, glass, paperWidth, split } = geometry;
    const distance = headerHeight - sequence.getBoundingClientRect().top;
    // Suavizar los pasos de la rueda solo en la cámara. El documento,
    // los enlaces directos y el panel de cobro siguen el scroll nativo.
    const target = Math.max(0, Math.min(approach, distance));
    const dt = lastFrame ? Math.min(50, now - lastFrame) : 16;
    lastFrame = 0;
    if (now && distance <= approach && Math.abs(target - cameraDistance) > .25) {
      cameraDistance += (target - cameraDistance) * (1 - Math.exp(-dt / 55));
      lastFrame = now;
      queueDraw();
    } else {
      cameraDistance = target;
    }
    const progress = cameraDistance / approach;
    phone.style.setProperty('--turn', smoothStep(progress / .45));
    phone.style.setProperty('--sale', smoothStep((progress - .12) / .23));
    const zoomProgress = smoothStep((progress - .16) / .80);
    const copy = 1 - smoothStep((progress - .28) / .26);
    const move = smoothStep((progress - .26) / .42);
    const handoff = smoothStep((progress - .54) / .08);
    const settle = smoothStep((distance - approach) / travel);
    const style = sequence.style;
    // Una única escala para ambos ejes. La cámara apunta al centro del papel.
    // En el primer plano conservamos el encabezado hasta el total. Al
    // abrir la caja recuperamos el pie del papel y el ancho del panel.
    const crop = split ? smoothStep((progress - .66) / .26) : 0;
    const detailHeight = split ? paper.height - 96 : paper.height;
    const detailWidth = Math.min(width * (split ? .62 : .96),
      (height - (split ? 72 : 110)) * paper.width / detailHeight);
    const visibleHeight = paper.height - (paper.height - detailHeight) * crop * (1 - settle);
    const targetZoom = detailWidth / (glass * 432 / 512);
    const zoom = Math.pow(targetZoom, zoomProgress);
    const screenHeight = glass * zoom * 3.4 / 1.62;
    const offset = (390 + 216 * visibleHeight / paper.width) / 1075 - .5;
    // Mantenemos el cristal y el bisel hasta que entra el panel de cobro.
    phone.style.setProperty('--clear-screen', smoothStep((progress - .62) / .04));
    style.setProperty('--phone-transform', `translate3d(${dx * move}px,${(dy - offset * screenHeight) * move}px,0)`);
    phone.style.setProperty('--camera-zoom', 1 + .17 * zoomProgress);
    phone.style.setProperty('--phone-zoom', zoom);
    phone.style.setProperty('--approach', 1 - copy);
    style.setProperty('--copy-opacity', copy);
    style.setProperty('--copy-shift', -36 * (1 - copy) + 'px');
    style.setProperty('--phone-opacity', split ? 1 - smoothStep(settle / .65) : 1);
    style.setProperty('--screen-opacity', handoff);
    style.setProperty('--controls-opacity', handoff);
    const uncover = smoothStep((distance - approach - travel) / headerHeight);
    document.documentElement.style.setProperty('--dz-nav', -headerHeight * (1 - copy) * (1 - uncover) + 'px');
    // Tras la coincidencia 3D/HTML, desplazar el mismo papel hacia el panel.
    const projected = glass * zoom * 432 / 512;
    const liveWidth = projected + (split ? (paperWidth - projected) * settle : 0);
    style.setProperty('--paper-height', visibleHeight);
    // El panel entra con un desplazamiento corto aunque el scroll recorra
    // toda la distancia de la transición.
    demo.style.setProperty('--panel-shift', Math.min(0, distance - approach - travel) + 35 * (1 - settle) + 'px');
    // Mientras termina el desplazamiento, el papel sigue el centro
    // proyectado de la textura, incluso durante el fundido.
    const x = width / 2 - dx * (1 - move) + (split ? Math.min(width * .239, 322) * settle : 0);
    const y = height / 2 - (dy - offset * screenHeight) * (1 - move);
    style.setProperty('--paper-width', liveWidth + 'px');
    style.setProperty('--paper-x', x + 'px');
    style.setProperty('--paper-y', y + 'px');
    style.setProperty('--backdrop', split ? smoothStep(settle / .65) : 0);
    style.setProperty('--panel', smoothStep(settle / .8));
    phone.dispatchEvent(new Event('dz-paint'));
    demo.style.setProperty('--demo-opacity', smoothStep((settle - .22) / .65));
    demo.style.pointerEvents = split && settle < .4 ? 'none' : '';
    captionLink.hidden = split && settle > .8;
    hero.inert = copy < .12;
    tour.inert = handoff < .5;
    skip.hidden = copy >= .12 || handoff >= .5;
  }

  function queueDraw() {
    if (geometry && !frame) frame = requestAnimationFrame(draw);
  }

  function measure() {
    const headerHeight = Math.ceil(header.getBoundingClientRect().height);
    const width = sequence.clientWidth;
    const height = window.innerHeight;
    const glass = Number(phone.style.getPropertyValue('--glass-width'));
    const split = width >= 861 && height >= 530;
    if (!glass || !phone.classList.contains('cine') || reducedMotion.matches ||
        pause.getAttribute('aria-pressed') === 'true' || height < 435) {
      geometry = null;
      lastFrame = 0;
      captionLink.hidden = false;
      demo.style.pointerEvents = '';
      sequence.removeAttribute('data-motion');
      sequence.removeAttribute('data-split');
      document.documentElement.style.removeProperty('--dz-nav');
      for (const key of ['--turn','--sale','--approach','--camera-zoom','--phone-zoom','--clear-screen']) phone.style.removeProperty(key);
      hero.inert = tour.inert = false;
      skip.hidden = true;
      tour.removeAttribute('data-motion');
      staticTicket.hidden = false;
      return;
    }
    const approach = Math.round(Math.min(1320, Math.max(625, height * 1.4)));
    const travel = split ? Math.round(Math.min(540, height * .66)) : 62;
    const paperWidth = Math.min(width * (split ? .40 : .94), (height - (split ? 128 : 110)) * paper.width / paper.height, 550);
    sequence.style.setProperty('--header-height', headerHeight + 'px');
    sequence.style.setProperty('--dz-travel', (approach + travel) + 'px');
    sequence.setAttribute('data-motion', '');
    sequence.toggleAttribute('data-split', split);
    staticTicket.hidden = true;
    tour.setAttribute('data-motion', '');
    const dx = width / 2 - phone.offsetLeft - phone.offsetWidth / 2;
    const dy = height / 2 - phone.offsetTop - phone.offsetHeight / 2;
    geometry = { headerHeight, approach, travel, width, height, dx, dy, glass, paperWidth, split };
    cancelAnimationFrame(frame);
    draw();
  }

  window.addEventListener('scroll', queueDraw, { passive: true });
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', measure);
  // Al alternar desde DZ, conservar la caja visible aunque cambie la altura
  // del recorrido entre el modo fijo y el documento sin animación.
  let fromBox = false;
  toolbar.querySelector('#pausa-dz').addEventListener('click', () => { fromBox = true; });
  phone.addEventListener('dz-camera', measure);
  new MutationObserver(measure).observe(phone, { attributeFilter: ['class'] });
  new MutationObserver(() => {
    const atBox = fromBox;
    fromBox = false;
    measure();
    if (!atBox) return;
    const offset = geometry
      ? sequence.getBoundingClientRect().top - geometry.headerHeight + geometry.approach
      : tour.getBoundingClientRect().top - header.offsetHeight - 12;
    window.scrollBy({ top: offset, behavior: 'instant' });
    draw();
  }).observe(pause, { attributeFilter: ['aria-pressed'] });
  reducedMotion.addEventListener('change', measure);
  const observer = new ResizeObserver(measure);
  observer.observe(header);
  observer.observe(phone);
  observer.observe(hero);
  observer.observe(toolbar);

  measure();
  const reveal = () => {
    measure();
    document.documentElement.classList.remove('dz-loading');
  };
  if (document.fonts) {
    Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 150))]).then(reveal);
  } else {
    reveal();
  }

  const action = demo.querySelector('#demo-dz-accion');
  const announcement = demo.querySelector('#demo-dz-estado');
  const steps = [...demo.querySelectorAll('.dz-demo-steps li')];
  const panels = [...demo.querySelectorAll('[data-dz-panel]')];
  const actions = ['Simular cobro', 'Ver despacho', 'Reiniciar demo'];
  const messages = [
    'Demo reiniciada. Venta de muestra lista para cobrar.',
    'Cobro simulado. Ticket emitido por 10 dólares con 90 centavos.',
    'El pedido de muestra está listo para despacho.'
  ];
  let step = 0;

  // Con Tab se puede alcanzar el botón antes de que aparezca el panel.
  action.addEventListener('focus', () => {
    if (geometry?.split && Number(demo.style.getPropertyValue('--demo-opacity')) < 1) {
      demo.scrollIntoView({ block: 'start', behavior: 'instant' });
      draw();
    }
  });
  action.hidden = false;
  action.addEventListener('click', () => {
    steps[step].removeAttribute('aria-current');
    panels[step].hidden = true;
    step = (step + 1) % actions.length;
    steps[step].setAttribute('aria-current', 'step');
    panels[step].hidden = false;
    action.textContent = actions[step];
    announcement.textContent = messages[step];
  });
})();
