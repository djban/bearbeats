for (const link of document.querySelectorAll('nav a')) {
  if (link.pathname === location.pathname) link.setAttribute('aria-current', 'page');
}

const layouts = document.querySelector('details');
if (layouts) {
  document.addEventListener('click', event => {
    if (!layouts.contains(event.target)) layouts.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && layouts.open) {
      layouts.open = false;
      layouts.querySelector('summary').focus();
    }
  });
}
