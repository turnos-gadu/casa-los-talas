/**
 * Contenido de muestra. Se usa solo cuando no hay Supabase configurado.
 * El campo meta.isDemo activa una franja visible en la landing.
 */

export const demoContent = {
  meta: { isDemo: true },
  brand: { name: "Casa Los Talas", tagline: "Alquiler temporario" },
  hero: {
    title: "Una casa para bajar el ritmo.",
    zone: "Zona residencial · Argentina",
    description:
      "Luz de mañana, sobremesas largas y un jardín para quedarse. Una casa completa para encontrarse, sin apuro.",
    priceVisible: false,
    priceAmount: "",
    pricePeriod: "por noche",
    priceNote: "",
  },
  facts: { bedrooms: 3, bathrooms: 2, rooms: 4, parking: 1, areaM2: 142 },
  about: {
    title: "La casa se disfruta despacio.",
    body:
      "Ambientes amplios, materiales cálidos y luz natural que acompaña todo el día. Pensada para compartir sin perder rincones para estar en calma.\n\nHay lugar para cocinar juntos, leer en el sillón y terminar la tarde en el patio. Durante tu estadía, la casa es de uso exclusivo.",
  },
  gallery: {
    title: "Cada ambiente, con su propio tiempo.",
    intro:
      "Recorré los espacios que hacen de esta casa un lugar para quedarse más días de los previstos.",
  },
  equipment: {
    title: "Todo lo necesario para sentirte en casa.",
    intro:
      "Equipamiento pensado para que la estadía sea simple, incluso en los días de mucho calor o de mucho frío.",
    airConditioners: [
      { id: "ac-demo-1", space: "Living y comedor", frigorias: 6000, mode: "frio-calor" },
      { id: "ac-demo-2", space: "Dormitorio principal", frigorias: 3500, mode: "frio-calor" },
      { id: "ac-demo-3", space: "Dormitorio 2", frigorias: 3000, mode: "frio" },
      { id: "ac-demo-4", space: "Dormitorio 3", frigorias: 3000, mode: "frio-calor" },
    ],
    bathrooms: [
      {
        id: "bath-demo-1",
        name: "Baño principal",
        enSuite: true,
        shower: "Ducha con mampara",
        hotWater: "Termotanque",
      },
      {
        id: "bath-demo-2",
        name: "Baño de visitas",
        enSuite: false,
        shower: "Bañera con ducha",
        hotWater: "Termotanque",
      },
    ],
    heating: [
      { id: "heating-demo-1", title: "Calefacción central", detail: "Radiadores en living, comedor y dormitorios." },
      { id: "heating-demo-2", title: "Estufa a leña", detail: "En el living, para las noches frías." },
    ],
    kitchen: [
      { id: "kitchen-demo-1", title: "Cocina equipada", detail: "Horno, anafe, heladera con freezer y lavavajillas." },
      { id: "kitchen-demo-2", title: "Mesa para ocho", detail: "Un comedor integrado para compartir sin apuro." },
    ],
    extras: [
      { id: "extras-demo-1", title: "Wi-Fi de alta velocidad", detail: "Ideal para trabajar unos días o hacer una pausa conectada." },
      { id: "extras-demo-2", title: "Ropa de cama y toallas", detail: "Incluidas para todas las personas de la reserva." },
      { id: "extras-demo-3", title: "Lavarropas", detail: "En el lavadero, con lugar para tender." },
      { id: "extras-demo-4", title: "Estacionamiento privado", detail: "Espacio para un vehículo dentro del predio." },
    ],
  },
  location: {
    title: "Un punto tranquilo, cerca de todo.",
    intro:
      "La casa está en una zona residencial, a pocos minutos de los servicios y con accesos simples para llegar en auto o en transporte público.",
    mapEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!1m2!2m1!1sC%C3%B3rdoba,+Argentina",
    mapLink: "https://www.google.com/maps/search/?api=1&query=C%C3%B3rdoba%2C+Argentina",
    nearby: [
      { id: "nearby-demo-1", name: "Cafés y panadería", detail: "A 4 minutos a pie." },
      { id: "nearby-demo-2", name: "Supermercado", detail: "A 6 minutos en auto." },
      { id: "nearby-demo-3", name: "Parque y paseo arbolado", detail: "A 8 minutos a pie." },
      { id: "nearby-demo-4", name: "Centro de la ciudad", detail: "A 15 minutos en auto." },
    ],
  },
  contact: {
    title: "¿Ordenamos las fechas?",
    intro:
      "Contanos cuándo querés venir y cuántas personas viajan. Te respondemos con disponibilidad y condiciones.",
    phone: "+54 9 11 5555 0100",
    whatsapp: "5491155550100",
    whatsappMessage: "Hola, quisiera consultar disponibilidad para la casa.",
  },
};

export const demoPhotos = [
  {
    id: "demo-photo-01",
    storage_path: "",
    demoUrl: "./assets/img/demo/fachada-jardin.webp",
    mobileDemoUrl: "./assets/img/demo/hero-mobile.webp",
    category: "exterior-patio",
    title: "La fachada, desde el jardín",
    description:
      "Volúmenes simples, cielo abierto y un jardín que recibe la mañana. La entrada de piedra marca el primer cambio de ritmo: ya estás de vacaciones.",
    sort_order: 0,
  },
  {
    id: "demo-photo-02",
    storage_path: "",
    demoUrl: "./assets/img/demo/living-luz.webp",
    category: "living-comedor",
    title: "Living de doble altura",
    description:
      "Sillones amplios, escalera de madera y ventanales que llevan el verde hacia adentro. Un espacio para estar juntos sin sentirse apretados.",
    sort_order: 1,
  },
  {
    id: "demo-photo-03",
    storage_path: "",
    demoUrl: "./assets/img/demo/living-ventanal.webp",
    category: "living-comedor",
    title: "El rincón de los ventanales",
    description:
      "Luz suave durante todo el día y un sillón cómodo para leer o conversar. El lugar de la casa donde el tiempo pasa más despacio.",
    sort_order: 2,
  },
  {
    id: "demo-photo-04",
    storage_path: "",
    demoUrl: "./assets/img/demo/comedor-madera.webp",
    category: "living-comedor",
    title: "Comedor integrado",
    description:
      "Una mesa larga de madera y mucha luz natural para desayunos que se estiran. Integrado a la cocina, invita a cocinar y compartir en el mismo espacio.",
    sort_order: 3,
  },
  {
    id: "demo-photo-05",
    storage_path: "",
    demoUrl: "./assets/img/demo/cocina-madera.webp",
    category: "cocina",
    title: "Cocina cálida, con lugar para todos",
    description:
      "Madera natural, isla de trabajo y una mesa junto al ventanal. Un ambiente pensado para cocinar sin apuro y terminar la comida alrededor de la mesa.",
    sort_order: 4,
  },
  {
    id: "demo-photo-06",
    storage_path: "",
    demoUrl: "./assets/img/demo/dormitorio-principal.webp",
    category: "dormitorios",
    title: "Dormitorio principal",
    description:
      "Cama amplia, espejo de piso y pisos de madera. Un dormitorio cálido y silencioso, con espacio de guardado y luz natural al despertar.",
    sort_order: 5,
  },
  {
    id: "demo-photo-07",
    storage_path: "",
    demoUrl: "./assets/img/demo/dormitorio-serena.webp",
    category: "dormitorios",
    title: "Un dormitorio para descansar",
    description:
      "Tonos claros, cama matrimonial y luz cálida de apoyo. Un cuarto sereno para desconectar del ruido y dormir hasta tarde si el día lo permite.",
    sort_order: 6,
  },
  {
    id: "demo-photo-08",
    storage_path: "",
    demoUrl: "./assets/img/demo/bano-piedra.webp",
    category: "banos",
    title: "Baño de piedra y madera",
    description:
      "Revestimiento gris, bacha sobre mesada de madera y ducha de lluvia. Un baño de líneas limpias, con todo lo necesario a mano.",
    sort_order: 7,
  },
  {
    id: "demo-photo-09",
    storage_path: "",
    demoUrl: "./assets/img/demo/bano-luz.webp",
    category: "banos",
    title: "Baño luminoso",
    description:
      "Bañera independiente, ducha con mampara y un ventanal que ilumina todo el ambiente. La pausa ideal después de un día de paseo.",
    sort_order: 8,
  },
  {
    id: "demo-photo-10",
    storage_path: "",
    demoUrl: "./assets/img/demo/patio-sombra.webp",
    category: "exterior-patio",
    title: "Tardes de patio",
    description:
      "Una mesa exterior, sillas de hierro y la sombra justa para quedarse. El escenario ideal para un café largo o una cena al aire libre.",
    sort_order: 9,
  },
  {
    id: "demo-photo-11",
    storage_path: "",
    demoUrl: "./assets/img/demo/patio-jardin.webp",
    category: "exterior-patio",
    title: "La mesa bajo los árboles",
    description:
      "Un rincón de sombra y vegetación para almorzar sin mirar el reloj. La mesa de madera y las sillas invitan a quedarse un rato más.",
    sort_order: 10,
  },
  {
    id: "demo-photo-12",
    storage_path: "",
    demoUrl: "./assets/img/demo/lavadero.webp",
    category: "equipamiento",
    title: "Lavadero listo para usar",
    description:
      "Lavarropas, mesada de apoyo y un espacio luminoso con plantas. Práctico para estadías largas y para viajar con menos valijas.",
    sort_order: 11,
  },
];
