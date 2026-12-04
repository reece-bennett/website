const $ = selectors => document.querySelector(selectors);

const header = $("header");
if (header) {
  const headerHeight = header.offsetHeight;
  const about = $("#about");
  const yPos = about ? about.offsetTop - headerHeight : 0;

  function checkHeader() {
    if (window.pageYOffset >= yPos) {
      header.classList.add("shown");
    } else {
      header.classList.remove("shown");
    }
  }

  window.onscroll = checkHeader;
  checkHeader();

  const navbarButton = $("#navbar-button");
  if (navbarButton) {
    navbarButton.addEventListener("click", () => {
      header.classList.toggle("open");
    });
  }
}