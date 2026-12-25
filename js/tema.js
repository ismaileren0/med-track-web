/* Sayfa çizilmeden önce temayı uygular; böylece açılışta renk sıçraması olmaz. */
(function () {
  var t = null;
  try { t = localStorage.getItem('medtrack_tema'); } catch (e) {}
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
})();
