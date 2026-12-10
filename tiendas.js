// Perfiles de tienda. Sin `?tienda=`, la app es genérica: cualquiera prueba un objeto
// a tamaño real y comparte las medidas por WhatsApp con quien quiera.
// Con `?tienda=<id>` el link sale con la marca, el color y el WhatsApp de esa tienda,
// y el botón le pide el precio directo a ella.

export const GENERICA = {
  id: 'sin-tienda',
  nombre: 'Lo veo en mi casa',
  sub: 'Probalo a tamaño real antes de comprarlo',
  whatsapp: null,
  color: '#1f3b4d',
  acento: '#8fc1d6',
  pie: 'Lo veo en mi casa',
};

export const TIENDAS = {
  'madera-viva': {
    id: 'madera-viva',
    nombre: 'Madera Viva',
    sub: 'Muebles a medida · Uruguay',
    whatsapp: '59897773384',
    color: '#1b4d3a',
    acento: '#7fc4a2',
    pie: 'Madera Viva · WhatsApp 097 773 384 · Envíos a todo Uruguay',
  },
};
