(() => {
  const tour = document.querySelector('#recorrido-dz');
  const image = tour.querySelector('.dz-window img');
  const pause = document.querySelector('#pausa');
  const header = document.querySelector('.cabecera');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // Área impresa del comprobante en la captura original de 1366 × 820.
  // El margen exterior del papel puede recortarse en pantallas estrechas.
  const ticket = { left: 544, top: 208, width: 278, height: 403 };
  const imageWidth = Number(image.getAttribute('width'));
  const imageHeight = Number(image.getAttribute('height'));
  let geometry;
  let frame = 0;

  function draw() {
    frame = 0;
    if (!geometry) return;
    const { top, travel, width, initialWidth, initialHeight, finalHeight } = geometry;
    const progress = Math.max(0, Math.min(1, (top - tour.getBoundingClientRect().top) / travel));
    const eased = progress * progress * (3 - 2 * progress);
    const frameWidth = initialWidth + (width - initialWidth) * eased;
    const height = initialHeight + (finalHeight - initialHeight) * eased;
    const base = width / imageWidth;
    const initialScale = initialWidth / width;
    const finalScale = Math.min(width / (ticket.width + 8), finalHeight / (ticket.height + 28)) / base;
    const scale = initialScale + (finalScale - initialScale) * eased;
    const targetX = ticket.left + ticket.width / 2;
    const targetY = ticket.top + ticket.height / 2;
    // Mantiene la venta en curso a la vista al empezar a acercar la cámara.
    const pan = 164 * eased * (1 - eased) ** 2;
    const centerX = imageWidth / 2 + (targetX - imageWidth / 2) * eased + pan;
    const centerY = imageHeight / 2 + (targetY - imageHeight / 2) * eased;
    const x = frameWidth / 2 - centerX * base * scale;
    const y = height / 2 - centerY * base * scale;
    tour.style.setProperty('--dz-frame-width', `${frameWidth}px`);
    tour.style.setProperty('--dz-frame-height', `${height}px`);
    tour.style.setProperty('--dz-transform', `translate3d(${x}px,${y}px,0) scale(${scale})`);
  }

  function queueDraw() {
    if (geometry && !frame) frame = requestAnimationFrame(draw);
  }

  function measure() {
    const top = Math.ceil(header.getBoundingClientRect().height) + 12;
    document.documentElement.style.setProperty('--dz-top', `${top}px`);
    const width = tour.clientWidth;
    const viewportHeight = window.innerHeight;
    const available = Math.min(620, viewportHeight - top - 50);
    // Measure from the document start so resizing or pausing mid-scroll cannot
    // change the framing the visitor will see when they return to the top.
    const openingTop = tour.getBoundingClientRect().top + window.scrollY;
    const openingRoom = Math.max(1, viewportHeight - openingTop - 12);
    const initialHeight = Math.min(openingRoom, width * imageHeight / imageWidth);
    const initialWidth = initialHeight * imageWidth / imageHeight;
    tour.style.setProperty('--dz-opening-width', `${initialWidth}px`);

    if (reducedMotion.matches || pause.getAttribute('aria-pressed') === 'true' || available < 240) {
      geometry = null;
      tour.removeAttribute('data-motion');
      return;
    }

    const finalHeight = Math.min(available, Math.max(initialHeight, width * (ticket.height + 28) / (ticket.width + 8)));
    const travel = Math.round(Math.max(260, Math.min(440, viewportHeight * .52)));
    geometry = { top, travel, width, initialWidth, initialHeight, finalHeight };
    tour.style.setProperty('--dz-image-width', `${width}px`);
    tour.style.setProperty('--dz-stage-height', `${finalHeight}px`);
    tour.style.setProperty('--dz-travel', `${travel}px`);
    tour.setAttribute('data-motion', '');
    cancelAnimationFrame(frame);
    draw();
  }

  window.addEventListener('scroll', queueDraw, { passive: true });
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', measure);
  pause.addEventListener('click', measure);
  reducedMotion.addEventListener('change', measure);
  const observer = new ResizeObserver(measure);
  observer.observe(header);
  observer.observe(document.querySelector('.dz-intro'));
  observer.observe(document.querySelector('.dz-scene-head'));
  measure();

  const demo = document.querySelector('#demo-dz');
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
