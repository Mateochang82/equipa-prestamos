// Reproducción voluntaria; la continuación se ofrece sin cambiar de página sola.
export function iniciarBienvenida() {
  const zona = document.querySelector('[data-zone="bienvenida"]');
  const video = zona.querySelector('[data-welcome-video]');
  const play = zona.querySelector('[data-welcome-play]');
  const estado = zona.querySelector('[data-welcome-status]');
  const entrar = zona.querySelector('[data-welcome-enter]');
  const repetir = zona.querySelector('[data-welcome-replay]');
  const saltar = zona.querySelector('[data-welcome-skip]');
  const pasos = [...zona.querySelectorAll('[data-welcome-seek]')];
  let finalizado = false;

  function metadatos() {
    if (!Number.isFinite(video.duration)) return;
    const segundos = Math.ceil(video.duration);
    zona.querySelector('[data-welcome-duration]').textContent = `${Math.floor(segundos / 60)} min ${String(segundos % 60).padStart(2, '0')} s`;
    pasos.forEach((b) => { b.disabled = false; });
  }

  async function reproducir() {
    try {
      await video.play();
    } catch {
      estado.textContent = 'No se pudo iniciar el video. Prueba con los controles del reproductor o continúa al proyecto.';
      entrar.hidden = false;
    }
  }

  play.addEventListener('click', reproducir);
  video.addEventListener('loadedmetadata', metadatos);
  if (video.readyState >= 1) metadatos();
  video.addEventListener('play', () => {
    play.hidden = true;
    estado.textContent = 'Presentación en curso. Puedes pausar, avanzar o retroceder cuando quieras.';
  });
  video.addEventListener('pause', () => {
    if (!video.ended && !video.error) estado.textContent = 'Presentación en pausa. Continúa cuando estén listos.';
  });
  function finalizar() {
    finalizado = true;
    entrar.hidden = false;
    repetir.hidden = false;
    saltar.hidden = true;
    estado.textContent = 'La introducción termina aquí. Ahora, exploremos el proyecto.';
    if (!zona.hidden && !document.fullscreenElement) entrar.focus({ preventScroll: true });
  }
  video.addEventListener('ended', finalizar);
  // Buscar el último instante con el video pausado también permite continuar.
  video.addEventListener('seeked', () => { if (video.ended) finalizar(); });
  video.addEventListener('error', () => {
    play.hidden = true;
    entrar.hidden = false;
    pasos.forEach((b) => { b.disabled = true; });
    estado.textContent = 'No se pudo cargar el video. Puedes continuar al proyecto con el botón Entrar a Equipa.';
  });
  pasos.forEach((b) => b.addEventListener('click', () => {
    if (Number.isFinite(video.duration)) video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + Number(b.dataset.welcomeSeek)));
  }));
  repetir.addEventListener('click', () => {
    video.currentTime = 0;
    reproducir();
    video.focus({ preventScroll: true });
  });

  return {
    suspender() { video.pause(); },
    mostrar() {
      if (finalizado && video.ended) estado.textContent = 'La introducción termina aquí. Ahora, exploremos el proyecto.';
    },
  };
}
