import { BadgeDollarSign, Images, Megaphone, MessageCircle, Smartphone, Users, type LucideIcon } from 'lucide-react';

export type FieldKey =
  | 'vendePorWhatsApp'
  | 'tipoDeWhatsApp'
  | 'comoMuestraProductos'
  | 'gestionDeConversaciones'
  | 'inversionEnPublicidad'
  | 'disposicionAInvertir';

export const QUESTIONS: { key: FieldKey; title: string; icon: LucideIcon; options: string[] }[] = [
  { key: 'vendePorWhatsApp', icon: MessageCircle, title: '¿Actualmente vendes tus productos por WhatsApp?', options: ['Sí', 'No'] },
  {
    key: 'tipoDeWhatsApp', icon: Smartphone,
    title: '¿Qué tipo de WhatsApp utilizas para vender?',
    options: ['WhatsApp personal', 'WhatsApp Business', 'WhatsApp API', 'No estoy seguro'],
  },
  {
    key: 'comoMuestraProductos', icon: Images,
    title: '¿Cómo muestras tus productos por WhatsApp?',
    options: ['Envío fotos y precios.', 'Catálogo de WhatsApp.', 'Catálogo PDF.', 'Enlace a mi tienda online.', 'Utilizo varias opciones.'],
  },
  {
    key: 'gestionDeConversaciones', icon: Users,
    title: '¿Cómo gestionas tus conversaciones y pedidos?',
    options: ['Yo atiendo todo.', 'Tengo un equipo.', 'Utilizo un CRM.', 'No tengo un proceso organizado.'],
  },
  {
    key: 'inversionEnPublicidad', icon: Megaphone,
    title: '¿Cuánto inviertes al mes en publicidad digital?',
    options: ['No invierto actualmente.', 'Menos de $150', 'Entre $150 y $500', 'Entre $501 y $1000', 'Más de $1000.'],
  },
  {
    key: 'disposicionAInvertir', icon: BadgeDollarSign,
    title: '¿Qué presupuesto suele destinar tu negocio a herramientas o mejoras para vender mejor?',
    options: ['No tengo un presupuesto definido.', 'Menos de $100', 'Entre $100 y $300', 'Entre $301 y $500', 'Más de $500', 'Depende de la propuesta.'],
  },
];
