const winterMonths = new Set([11, 0, 1]);
const seasonalBackground = winterMonths.has(new Date().getMonth())
    ? '/static/img/backgrounds/winter.png'
    : '/static/img/backgrounds/normal.png';
document.documentElement.style.setProperty(
    '--seasonal-background',
    `url("${seasonalBackground}")`
);

document.addEventListener('DOMContentLoaded', () => {
    const currentYear = new Date().getFullYear();
    document.querySelectorAll('[data-current-year]').forEach((year) => {
        year.textContent = currentYear;
    });
});

document.addEventListener("DOMContentLoaded", () => {
    // ЛОГІКА ДЛЯ АДАПТИВНОГО МЕНЮ
    const menuToggle = document.querySelector('.menu-toggle');
    const navMenu = document.querySelector('.nav-menu');

    if (menuToggle && navMenu) {
        menuToggle.addEventListener('click', () => {
            const isExpanded = menuToggle.getAttribute('aria-expanded') === 'true' || false;

            // Перемикаємо клас active для відображення меню
            navMenu.classList.toggle('active');

            // Оновлюємо атрибут для доступності
            menuToggle.setAttribute('aria-expanded', !isExpanded);
        });
    }
});

document.addEventListener("DOMContentLoaded", () => {
    const loaderWrapper = document.getElementById('loader-wrapper');
    if (loaderWrapper) {
        loaderWrapper.style.display = 'none';
    }
});
