(() => {
  const tour = document.querySelector('#recorrido-dz');
  const image = tour.querySelector('.dz-window img');
  const toolbar = tour.querySelector('.dz-scene-head');
  const caption = tour.querySelector('figcaption');
  const staticTicket = tour.querySelector('.dz-static-ticket');
  const pause = document.querySelector('#pausa');
  const header = document.querySelector('.cabecera');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const wideOpening = matchMedia('(min-width: 1050px)');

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

  function draw() {
    frame = 0;
    if (!geometry) return;
    const { top, travel, width, initialWidth, initialHeight, wideWidth, wideHeight, finalHeight } = geometry;
    const progress = (top - tour.getBoundingClientRect().top) / travel;
    const widenUntil = wideWidth - initialWidth >= 24 ? .29 : 0;
    const widening = widenUntil ? smoothStep(progress / widenUntil) : 0;
    const eased = smoothStep((progress - widenUntil) / (1 - widenUntil));
    // En escritorio, la pantalla completa gana espacio antes de enfocar el ticket.
    const overviewWidth = initialWidth + (wideWidth - initialWidth) * widening;
    const overviewHeight = initialHeight + (wideHeight - initialHeight) * widening;
    const frameWidth = overviewWidth + (width - overviewWidth) * eased;
    const height = overviewHeight + (finalHeight - overviewHeight) * eased;
    const base = width / imageWidth;
    const initialScale = overviewWidth / width;
    const finalScale = Math.min(width / focus.width, finalHeight / focus.height) / base;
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
    const controlsHeight = toolbar.offsetHeight + caption.offsetHeight;
    const available = Math.min(wideOpening.matches ? 680 : 620, viewportHeight - top - controlsHeight - 8);
    // Measure from the document start so resizing or pausing mid-scroll cannot
    // change the framing the visitor will see when they return to the top.
    const openingTop = tour.getBoundingClientRect().top + window.scrollY + toolbar.offsetHeight;
    const openingRoom = Math.max(1, viewportHeight - openingTop - 12);
    const initialHeight = Math.min(openingRoom, width * imageHeight / imageWidth);
    const initialWidth = initialHeight * imageWidth / imageHeight;
    tour.style.setProperty('--dz-opening-width', `${initialWidth}px`);

    if (reducedMotion.matches || pause.getAttribute('aria-pressed') === 'true' || available < 240) {
      geometry = null;
      tour.removeAttribute('data-motion');
      staticTicket.hidden = false;
      return;
    }

    const wideHeight = wideOpening.matches
      ? Math.max(initialHeight, Math.min(available, width * imageHeight / imageWidth))
      : initialHeight;
    const wideWidth = wideHeight * imageWidth / imageHeight;
    const finalHeight = Math.min(available, Math.max(wideHeight, width * focus.height / focus.width));
    const travel = Math.round(Math.max(235, Math.min(398, viewportHeight * .47)));
    geometry = { top, travel, width, initialWidth, initialHeight, wideWidth, wideHeight, finalHeight };
    staticTicket.hidden = true;
    tour.style.setProperty('--dz-image-width', `${width}px`);
    tour.style.setProperty('--dz-stage-height', `${finalHeight}px`);
    tour.style.setProperty('--dz-controls-height', `${controlsHeight}px`);
    tour.style.setProperty('--dz-travel', `${travel}px`);
    tour.setAttribute('data-motion', '');
    cancelAnimationFrame(frame);
    draw();
  }

  window.addEventListener('scroll', queueDraw, { passive: true });
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', measure);
  new MutationObserver(measure).observe(pause, { attributeFilter: ['aria-pressed'] });
  reducedMotion.addEventListener('change', measure);
  const observer = new ResizeObserver(measure);
  observer.observe(header);
  observer.observe(document.querySelector('.dz-intro'));
  observer.observe(toolbar);
  observer.observe(caption);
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
