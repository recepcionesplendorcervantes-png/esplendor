const nav = document.querySelector("nav");
const main = document.querySelector("main");
const demoNotice = document.getElementById("demoNotice");
const connectionNotice = document.getElementById("connectionNotice");
let current = 0;

function show(index) {
  current = index;
  Array.from(nav.children).forEach((button, buttonIndex) => {
    button.classList.toggle("active", buttonIndex === index);
    button.setAttribute("aria-current", buttonIndex === index ? "page" : "false");
    if (buttonIndex === index)
      nav.scrollLeft =
        button.offsetLeft - nav.clientWidth / 2 + button.offsetWidth / 2;
  });
  main.innerHTML =
    `<label>${tr("GUÍA DEL HUÉSPED")}</label><h2>${tr(index ? tabs[index] : "Horarios y servicios")}</h2><div class="grid ${index ? "details" : ""}">` +
    (index
      ? data[index]
          .map(([title, ...lines], itemIndex) => {
            const images = {
              1: ["prim", "el-m"],
              2: ["mont", "colo"],
              4: ["pizz", "bode"],
            };
            const image = images[index]?.[itemIndex];
            return `<article>${image ? `<img class="experience" alt="" src="${image}.webp">` : ""}<h3>${tr(title)}</h3>${lines.map((line) => `<p>${tr(line)}</p>`).join("")}<a class="pill dark" href="https://wa.me/59895738806?text=${encodeURIComponent(tr("Hola, quisiera consultar por ") + tr(title))}">${tr("Consultar por WhatsApp")}</a> <button type="button" class="pill dark" onclick="newRequest(5,this.closest('article').querySelector('h3').textContent)">${tr("Solicitar reserva")}</button></article>`;
          })
          .join("")
      : services
          .map(
            ([icon, title, info]) =>
              `<article ${icon === "wifi" ? 'class="click"' : ""}><img alt="" src="icons/${icon}.svg"><div><b>${tr(title)}</b><span>${icon === "wifi" ? `<button type="button">${tr(info)}</button>` : tr(info)}</span></div></article>`,
          )
          .join("")) +
    "</div>";
  if (!index) {
    const wifiCard = main.querySelector(".click");
    if (wifiCard) wifiCard.onclick = () => qr.showModal();
  }
}

for (const [index, tab] of tabs.entries()) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = tr(tab);
  button.setAttribute("aria-current", index ? "false" : "page");
  button.onclick = () => show(index);
  nav.append(button);
}

show(0);
if (window.APP_DEMO) demoNotice.hidden = false;
api("hotel_guide")
  .then(([row]) => {
    if (!row) throw Error("No hay contenido de guía.");
    apply(row.content || {});
    show(current);
  })
  .catch(() => {
    connectionNotice.hidden = false;
    connectionNotice.textContent = tr(
      "No se pudo cargar la guía actualizada; se muestra la información disponible.",
    );
  });
