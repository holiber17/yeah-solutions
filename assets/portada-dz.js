(() => {
  const tour = document.querySelector('#recorrido-dz');
  const sequence = tour.closest('.dz-sequence');
  const skip = sequence.querySelector('.dz-transition-skip');
  const hero = sequence.querySelector('#arriba');
  const phone = hero.querySelector('#escena');
  const image = tour.querySelector('.dz-window img');
  const toolbar = tour.querySelector('.dz-scene-head');
  const caption = tour.querySelector('figcaption');
  const staticTicket = tour.querySelector('.dz-static-ticket');
  const pause = document.querySelector('#pausa');
  const header = document.querySelector('.cabecera');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 760px)');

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
    const { headerHeight, approach, travel, width, finalHeight, dx, dy, aperture } = geometry;
    const distance = headerHeight - sequence.getBoundingClientRect().top;
    const phase = distance / approach;
    const move = smoothStep(phase / .62);
    const reveal = smoothStep((phase - .31) / .22);
    const expand = smoothStep((phase - .43) / .54);
    const copy = 1 - smoothStep(phase / .34);
    const controls = smoothStep((phase - .88) / .12);
    const handoff = smoothStep((phase - .95) / .05);
    const growth = smoothStep(phase / .97);
    const zoom = 1 + (geometry.maxZoom - 1) * growth;
    const cameraZoom = 1 + (geometry.mobile ? .58 : .46) * growth;
    const style = sequence.style;
    style.setProperty('--copy-opacity', copy);
    style.setProperty('--copy-shift', -36 * (1 - copy) + 'px');
    style.setProperty('--phone-transform', `translate3d(${dx * move}px,${dy * move}px,0)`);
    phone.style.setProperty('--camera-zoom', cameraZoom);
    phone.style.setProperty('--phone-zoom', zoom);
    phone.style.setProperty('--approach', smoothStep(phase / .32));
    style.setProperty('--controls-opacity', controls);
    // La proyección y la vista DOM comparten centro y tamaño al entregar el plano.
    const inScene = phone.classList.contains('dz-texture');
    const exit = inScene ? smoothStep((phase - .99) / .04) : smoothStep((phase - .55) / .26);
    style.setProperty('--phone-opacity', 1 - exit);
    style.setProperty('--paper-opacity', smoothStep((phase - .38) / .54));
    style.setProperty('--screen-opacity', inScene ? handoff : reveal);
    phone.style.setProperty('--dz-reveal', reveal);
    phone.style.setProperty('--dz-expand', expand);
    phone.style.setProperty('--dz-growth', growth);
    if (!inScene) {
      // Sin WebGL, abrir la misma foto a partir de la pantalla del teléfono plano.
      const remaining = 1 - expand;
      const fit = Math.min(1, aperture * zoom * 1.9 / finalHeight);
      const screenScale = fit + (1 - fit) * expand;
      const inset = Math.max(0, width - aperture * zoom / screenScale) * remaining / 2;
      style.setProperty('--screen-clip', `inset(0 ${inset}px round ${18 * remaining}px)`);
      style.setProperty('--screen-transform', `translate3d(${dx * (move - 1)}px,${dy * (move - 1)}px,0) scale(${screenScale})`);
    }
    hero.inert = copy < .25;
    tour.inert = controls < .25;
    skip.hidden = copy >= .25 || controls >= .25;
    const eased = smoothStep((distance - approach) / travel);
    const base = width / imageWidth;
    const finalScale = Math.min(width / focus.width, finalHeight / focus.height) / base;
    const initialScale = Math.min(finalScale, Math.max(1, finalHeight / (imageHeight * base)));
    const scale = initialScale + (finalScale - initialScale) * eased;
    const targetX = ticket.left + ticket.width / 2;
    const targetY = ticket.top + ticket.height / 2;

    const centerX = imageWidth / 2 + (targetX - imageWidth / 2) * eased;
    const centerY = imageHeight / 2 + (targetY - imageHeight / 2) * eased;
    const x = width / 2 - centerX * base * scale;
    const y = finalHeight / 2 - centerY * base * scale;

    tour.style.setProperty('--dz-transform', `translate3d(${x}px,${y}px,0) scale(${scale})`);
  }

  function queueDraw() {
    if (geometry && !frame) frame = requestAnimationFrame(draw);
  }

  function measure() {
    const top = Math.ceil(header.getBoundingClientRect().height) + 12;
    const headerHeight = top - 12;
    const width = sequence.clientWidth;
    const viewportHeight = window.innerHeight;
    // En escritorio los controles comparten fila debajo de la captura.
    const controlsHeight = desktop.matches
      ? Math.max(toolbar.offsetHeight, caption.offsetHeight)
      : toolbar.offsetHeight + caption.offsetHeight;
    const available = Math.min(desktop.matches ? 1080 : 620, viewportHeight - top - controlsHeight - 8);

    if (reducedMotion.matches || pause.getAttribute('aria-pressed') === 'true' || available < 240) {
      geometry = null;
      sequence.removeAttribute('data-motion');
      phone.style.removeProperty('--approach');
      phone.style.removeProperty('--dz-reveal');
      phone.style.removeProperty('--dz-expand');
      phone.style.removeProperty('--dz-growth');
      phone.style.removeProperty('--camera-zoom');
      phone.style.removeProperty('--phone-zoom');
      hero.inert = tour.inert = false;
      skip.hidden = true;
      tour.removeAttribute('data-motion');
      const staticWidth = Math.min(tour.clientWidth, Math.max(1, available) * imageWidth / imageHeight);
      tour.style.setProperty('--dz-opening-width', staticWidth + 'px');
      staticTicket.hidden = false;
      return;
    }

    const finalHeight = Math.min(available, width * focus.height / focus.width);
    const maxPhotoWidth = finalHeight * imageWidth / focus.height;
    // El cristal llega a los bordes del navegador. En el visor se recorta
    // el excedente de la foto, sin reducir su escala al pasar al detalle.
    const travel = Math.round(Math.max(280, Math.min(510, viewportHeight * .56)));
    const approach = Math.round(Math.min(980, Math.max(465, viewportHeight * 1.04)));
    sequence.style.setProperty('--header-height', headerHeight + 'px');
    sequence.style.setProperty('--dz-travel', (approach + travel) + 'px');
    sequence.setAttribute('data-motion', '');
    staticTicket.hidden = true;
    tour.style.setProperty('--dz-image-width', `${width}px`);
    tour.style.setProperty('--dz-stage-height', `${finalHeight}px`);
    tour.style.setProperty('--dz-controls-height', `${controlsHeight}px`);

    tour.setAttribute('data-motion', '');
    phone.style.setProperty('--dz-output-width', width);
    phone.style.setProperty('--dz-photo-limit', maxPhotoWidth);
    phone.style.setProperty('--dz-output-height', finalHeight);
    const dx = hero.clientWidth / 2 - phone.offsetLeft - phone.offsetWidth / 2;
    const centerY = tour.offsetTop + (desktop.matches ? 0 : toolbar.offsetHeight) + finalHeight / 2;
    const dy = centerY - phone.offsetTop - phone.offsetHeight / 2;
    const mobile = matchMedia('(max-width: 860px)').matches;
    // Reservar suficiente lienzo incluso en ventanas muy anchas.
    const maxZoom = Math.max(mobile ? 2.88 : 2.62,
      (mobile ? 1.58 : 1.46) * width / (phone.clientWidth * 1.1));
    const aperture = phone.querySelector('.telefono').offsetWidth * .65 || phone.clientHeight * .25;
    geometry = { maxZoom, mobile, headerHeight, approach, travel, width, finalHeight, dx, dy, aperture };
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
  new MutationObserver(queueDraw).observe(phone, { attributeFilter: ['class'] });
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
