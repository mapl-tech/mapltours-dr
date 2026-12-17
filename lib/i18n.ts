import { useCallback, useEffect, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface Language {
  code: string
  name: string
  flag: string
  currency: string
  currencySymbol: string
  rate: number
}

export const languages: Language[] = [
  { code: 'en', name: 'English', flag: '🇺🇸', currency: 'USD', currencySymbol: '$', rate: 1 },
  { code: 'en-gb', name: 'English (UK)', flag: '🇬🇧', currency: 'GBP', currencySymbol: '£', rate: 0.79 },
  { code: 'es', name: 'Español', flag: '🇪🇸', currency: 'EUR', currencySymbol: '€', rate: 0.92 },
  // Spanish for the Americas, in US dollars: the same translations (looked
  // up by the 'es' half of the code) without euros, which nobody from Mexico
  // to Argentina pays in. Prices here are exactly what the card is charged.
  { code: 'es-419', name: 'Español (América)', flag: '🌎', currency: 'USD', currencySymbol: '$', rate: 1 },
  { code: 'fr', name: 'Français', flag: '🇫🇷', currency: 'EUR', currencySymbol: '€', rate: 0.92 },
  { code: 'de', name: 'Deutsch', flag: '🇩🇪', currency: 'EUR', currencySymbol: '€', rate: 0.92 },
  { code: 'pt', name: 'Português', flag: '🇧🇷', currency: 'BRL', currencySymbol: 'R$', rate: 5.05 },
  { code: 'ja', name: '日本語', flag: '🇯🇵', currency: 'JPY', currencySymbol: '¥', rate: 154.50 },
  { code: 'zh', name: '中文', flag: '🇨🇳', currency: 'CNY', currencySymbol: '¥', rate: 7.24 },
  { code: 'ko', name: '한국어', flag: '🇰🇷', currency: 'KRW', currencySymbol: '₩', rate: 1365 },
]

const T: Record<string, Record<string, string>> = {
  es: {
    // The words the Dec 17 2026 walk found still in English on the translated pages: the home page's two buttons and price
    // line, the tour reel's facts, units and Next bar, the explore page's sentence, and the header's search and Who.
    'Book Your Airport Transfer': 'Reserva tu traslado del aeropuerto',
    'Explore Experiences': 'Ver experiencias',
    'From {price}': 'Desde {price}',
    'What\'s included': 'Qué incluye',
    'What\'s included and ages': 'Qué incluye y edades',
    'What\'s included and what to bring': 'Qué incluye y qué llevar',
    'What\'s included, ages and what to bring': 'Qué incluye, edades y qué llevar',
    'per person': 'por persona',
    'up to {n} people': 'hasta {n} personas',
    'Clips': 'Clips',
    'Next: {title}': 'Siguiente: {title}',
    'Hotel or cruise terminal pickup': 'Recogida en hotel o terminal de cruceros',
    'Private air-conditioned vehicle': 'Vehículo privado con aire acondicionado',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing.': 'Todos los tours que vendemos, privados para tu grupo, con la recogida en tu hotel o en la terminal de cruceros incluida en el precio. Filtra por lo que quieras hacer.',
    'Language and currency': 'Idioma y moneda',
    'Every hotel and its fare': 'Todos los hoteles y su tarifa',
    'Private rides from four airports': 'Traslados privados desde cuatro aeropuertos',
    'We price your trip for this many.': 'Calculamos tu viaje para este número de personas.',
    'Featured': 'Destacado',
    'Ages and fitness': 'Edad y forma física',
    'Pickup': 'Recogida',
    'Price': 'Precio',
    'Cancellation': 'Cancelación',
    'Hotel pickup in {area}': 'Recogida en tu hotel en {area}', 'Staying elsewhere?': '¿Te hospedas en otro lugar?',
    'Private, not pooled': 'Privado, sin compartir', 'A person on email': 'Una persona por correo', 'One price per vehicle': 'Un precio por vehículo', 'One fare for up to 4': 'Una tarifa hasta 4 personas', 'Paid to the people who drive it': 'Pagado a quienes te llevan',
    'Discover': 'Descubre', 'beyond the resort.': 'más allá del resort.',
    'What is included': 'Qué incluye', 'Not included': 'No incluido',
    'What to bring': 'Qué llevar', 'Good to know': 'Información útil',
    'Popular destinations': 'Destinos populares', 'Featured experiences': 'Experiencias destacadas',
    'Pause destinations': 'Pausar el carrusel de destinos', 'Play destinations': 'Reanudar el carrusel de destinos', 'Previous destination': 'Destino anterior', 'Next destination': 'Destino siguiente', '{n} tours': '{n} tours', '1 tour': '1 tour',
    'View all': 'Ver todo', 'Curated for you': 'Seleccionado para ti',
    'More experiences': 'Más experiencias', 'See all experiences': 'Ver todas las experiencias', 'Trending Now': 'Tendencia ahora',
    'All experiences': 'Todas las experiencias', 'Load more': 'Cargar más',
    'Add to Trip': 'Agregar al viaje', '✓ Added': '✓ Agregado', '✓ In Trip': '✓ En viaje',
    'Saved': 'Guardados', 'Explore': 'Explorar', 'Profile': 'Perfil', 'Itinerary': 'Itinerario', 'Checkout': 'Pagar',
    'Search destinations': 'Buscar destinos', 'Search destinations, activities...': 'Buscar destinos, actividades...',
    '/person': '/persona', 'From': 'Desde',
    'Food & Culture': 'Comida y cultura',
    'Your Itinerary': 'Tu itinerario', 'experience': 'experiencia', 'experiences': 'experiencias',
    'Add to your trip to see full details and what to bring.': 'Añade a tu viaje para ver todos los detalles y qué llevar.', 'Full details, what to bring and group size are in your itinerary.': 'Los detalles, qué llevar y el tamaño del grupo están en tu itinerario.', 'Pickup time': 'Hora de recogida', 'When your driver collects you': 'Cuándo te recoge tu conductor', 'Applies to your experience': 'Se aplica a tu experiencia', 'Fewer guests': 'Menos huéspedes', 'More guests': 'Más huéspedes', 'Pickup and drop-off': 'Recogida y regreso', 'Select your hotel, resort or airport': 'Elige tu hotel, resort o aeropuerto', 'Airports': 'Aeropuertos', 'Hotels & resorts': 'Hoteles y resorts', 'Cruise ports': 'Puertos de crucero', 'We collect you here and bring you back to the same place.': 'Te recogemos aquí y te devolvemos al mismo lugar.', 'Continue to checkout': 'Continuar al pago', 'Flexible cancellation within 48 hrs of booking': 'Cancelación flexible dentro de 48 horas de la reserva',
    'Remove': 'Eliminar', 'Subtotal': 'Subtotal', 'Service fee': 'Tarifa de servicio', 'Total': 'Total',
    'Review your trip': 'Revisa tu viaje', 'Your details': 'Tus datos', 'Payment': 'Pago',
    'First Name': 'Nombre', 'Last Name': 'Apellido', 'Email': 'Correo', 'Phone': 'Teléfono', 'Country': 'País',
    'Special Requests': 'Solicitudes especiales', 'Continue to details': 'Continuar a detalles',
    'Continue to payment': 'Continuar al pago', 'Complete booking': 'Completar reserva',
    'Booking Confirmed': 'Reserva confirmada', 'Explore more experiences': 'Explorar más experiencias',
    'Number of guests': 'Número de huéspedes', 'Applies to all': 'Aplica a todos',
    'Trip date': 'Fecha del viaje', 'All experiences on the same day': 'Todas las experiencias el mismo día',
    'Choose different dates for each tour': 'Elegir fechas diferentes para cada tour',
    'Use same date for all tours': 'Usar la misma fecha para todos los tours',
    'Activity Waiver & Release': 'Exención de actividad', 'Browse experiences': 'Explorar experiencias',
    'Your itinerary is empty': 'Tu itinerario está vacío', 'Order Summary': 'Resumen del pedido',
    'When': 'Cuándo', 'Where': 'Dónde', 'Who': 'Quién', 'Guests': 'Huéspedes', 'Any dates': 'Cualquier fecha',
    'Add a comment...': 'Agregar un comentario...', 'Comments': 'Comentarios', 'Reply': 'Responder',
    'Share': 'Compartir', 'Send': 'Enviar', 'No comments yet. Be the first!': 'Aún no hay comentarios. ¡Sé el primero!',
    'Why MAPL Tours Dominican Republic': 'Por qué MAPL Tours Dominican Republic',
    'The authenticity of local culture.': 'La autenticidad de la cultura local.', 'Booked in minutes, run by a local partner.': 'Se reserva en minutos y lo opera un socio local.',
    'The comfort of a private driver.': 'La comodidad de un conductor privado.',
    'Flexible cancellation': 'Cancelación flexible',
    'Contact Us': 'Contáctanos', 'Get in touch': 'Ponerse en contacto',
    'more': 'más',
    // Checkout - Details
    'Select country': 'Seleccionar país',
    'Transportation Details': 'Detalles de transporte',
    'We\'ll arrange your pickup and return': 'Organizaremos tu recogida y regreso',
    'Pickup Location': 'Lugar de recogida',
    'Drop-off Location': 'Lugar de entrega',
    'Search hotel, resort, or airport...': 'Buscar hotel, resort o aeropuerto...',
    'Same as pickup or different location...': 'Igual que la recogida u otra ubicación...',
    'Secure & encrypted': 'Seguro y encriptado',
    'Your information is protected with 256-bit SSL encryption': 'Tu información está protegida con encriptación SSL de 256 bits',
    'required': 'requerido',
    'invalid email': 'correo inválido',
    'invalid phone': 'teléfono inválido',
    // Checkout - Payment
    'Payment Details': 'Detalles de pago',
    'Complete Booking': 'Completar reserva',
    'Processing...': 'Procesando...',
    'Encrypted & secure': 'Encriptado y seguro',
    'Step': 'Paso',
    'of': 'de',
    'Back': 'Volver',
    'Previous step': 'Paso anterior',
    // Checkout - Review
    // Checkout - Confirmed
    // Concierge section
    'The MAPL Tours Dominican Republic Experience': 'La experiencia MAPL Tours Dominican Republic',
    'Pick the experiences you love. We arrange your private driver, host, and full itinerary from door to door.': 'Elige las experiencias que te gusten. Organizamos tu transporte privado, guía e itinerario completo de puerta a puerta.',
    'Choose what excites you': 'Elige lo que te emociona',
    'Browse the tours. Add the ones that speak to you.': 'Explora experiencias creadas por locales. Agrega las que te hablen.',
    'Tell us where you\'re staying': 'Dinos dónde te hospedas',
    'Your hotel, villa, or airport. We plan the route, the driver, and the timing.': 'Tu hotel, villa o aeropuerto. Planificamos la ruta, el guía y el transporte.',
    'Show up and enjoy': 'Preséntate y disfruta',
    'We pick you up, your host handles the rest, and we bring you back when it\'s done.': 'Te recogemos, tu guía se encarga del resto, y te llevamos de vuelta cuando termine.',
    'Private door-to-door transport': 'Transporte privado puerta a puerta',
    'How it works': 'Cómo funciona',
    // Transport section
    'Private Transport': 'Transporte privado',
    'Door-to-door service': 'Servicio puerta a puerta',
    'Vehicle rental': 'Alquiler de vehículo',
    'Fuel': 'Combustible',
    'Transport': 'Transporte',
    'day': 'día', 'days': 'días',
    // Profile
    'No upcoming trips. Start exploring!': 'Sin viajes próximos. ¡Comienza a explorar!',
    'Following': 'Siguiendo',
    // Explore
    'Try adjusting your filters': 'Intenta ajustar tus filtros',
    'No experiences found': 'No se encontraron experiencias',
    // Contact
    'Location': 'Ubicación', 'Hours': 'Horario',
    'Follow us': 'Síguenos',
    'Message Sent': 'Mensaje enviado',
    'Thank you for reaching out.': 'Gracias por comunicarte.',
    'Send us a message': 'Envíanos un mensaje',
    'We would love to hear from you': 'Nos encantaría saber de ti',
    'Name': 'Nombre', 'Subject': 'Asunto', 'Message': 'Mensaje',
    'Send Message': 'Enviar mensaje',
    'Secure checkout': 'Pago seguro',
    // Categories
    'Adventure': 'Aventura', 'Nature': 'Naturaleza', 'Music': 'Música', 'Food': 'Comida', 'Culture': 'Cultura', 'Water': 'Agua',
    // Tags
    'Cliff Diving': 'Salto de Acantilado', 'Sunset': 'Atardecer', 'Live Music': 'Música en vivo',
    'Hiking': 'Senderismo', 'Coffee': 'Café', 'Sunrise': 'Amanecer',
    'Cooking Class': 'Clase de Cocina', 'Beach': 'Playa',
    'Waterfalls': 'Cascadas', 'Swimming': 'Natación',
    'Heritage': 'Patrimonio',
    'Fishing': 'Pesca', 'Local Life': 'Vida Local',
    'Rafting': 'Rafting', 'River': 'Río', 'Scenic': 'Paisajístico',
    'Snorkeling': 'Snorkel', 'Rum Punch': 'Ponche de Ron',
    'Street Food': 'Comida Callejera', 'Markets': 'Mercados', 'Local Eats': 'Comida Local',
    'Cliff Jumping': 'Salto de Acantilado', 'Swimming Holes': 'Pozas Naturales', 'Viral on TikTok': 'Viral en TikTok',
    'Bioluminescence': 'Bioluminiscencia', 'Night Tour': 'Tour Nocturno', 'Bucket List': 'Lista de Deseos',
    'Bobsled': 'Bobsled', 'Zipline': 'Tirolesa',
    'Drumming': 'Percusión',
    'Waterfall': 'Cascada', 'Cave Swimming': 'Nado en Cueva', 'Hidden Gem': 'Joya Oculta',
    'Ice Cream': 'Helado',
    'History': 'Historia',
    'Rum Tasting': 'Degustación de ron',
    // Footer
    'Recommended on': 'Recomendado en',
    'Excellent': 'Excelente',
    'Airport transfers': 'Traslados del aeropuerto', 'All airport transfers': 'Todos los traslados', 'Book with your AI assistant': 'Reserva con tu asistente de IA', 'Company': 'Empresa', 'Resources': 'Recursos', 'Destinations': 'Destinos', 'Connect': 'Conectar', 'Find us on': 'Encuéntranos en',
    'About': 'Acerca de', 'Careers': 'Carreras', 'Press': 'Prensa', 'Blog': 'Blog',
    'Help Center': 'Centro de Ayuda', 'Safety': 'Seguridad', 'Accessibility': 'Accesibilidad', 'Gift Cards': 'Tarjetas de Regalo',
    // The cookie question (components/ConsentPrompt), asked first of visitors in the UK, the EU and the EEA.
    "Can we use cookies from Google, Meta and Hotjar to see how people use the site, measure our ads, and show our ads to people who have visited? Booking works the same either way.": "¿Podemos usar cookies de Google, Meta y Hotjar para ver cómo se usa el sitio, medir nuestros anuncios y mostrarlos a quienes han visitado el sitio? La reserva funciona igual en ambos casos.", "They are on now.": "Ahora están activadas.", "They are off now.": "Ahora están desactivadas.", "No thanks": "No, gracias", "Yes, that’s fine": "Sí, de acuerdo", "Close": "Cerrar", "Cookie choice": "Elección de cookies", "Measurement and advertising cookies are off, because your browser asks sites not to track you. There is nothing to choose here.": "Las cookies de medición y publicidad están desactivadas porque tu navegador pide a los sitios que no te rastreen. No hay nada que elegir aquí.",
    'Privacy Policy': 'Política de Privacidad', 'Terms of Service': 'Términos de Servicio', 'Cookie Preferences': 'Preferencias de Cookies',
    'All rights reserved.': 'Todos los derechos reservados.',
    'Full day': 'Día completo',
    // Dominican Republic: the home page
    'Discover the': 'Descubre la', 'Dominican Republic': 'República Dominicana',
    'Private airport rides and tours, run with the people who know the country best.': 'Traslados privados de aeropuerto y tours, de la mano de quienes mejor conocen el país.',
    'Watch the tours': 'Mira los tours en video', 'Most booked': 'Lo más reservado', 'Local drivers and guides': 'Conductores y guías locales',
    // Ready-made days (the home page rail and the itinerary)
    'Ready-made days': 'Días organizados', 'Whole days, already planned': 'Días completos, ya planeados',
    'Two or three experiences run back to back, in the right order, driven door to door. Book a ready-made day or build your own, you decide.': 'Dos o tres experiencias seguidas, en el orden correcto, con transporte de puerta a puerta. Reserva un día organizado o crea el tuyo, tú decides.',
    'Adding a ready-made day replaces {tour} in your itinerary.': 'Agregar un día organizado reemplaza {tour} en tu itinerario.',
    'Adding a ready-made day replaces the {n} tours in your itinerary.': 'Agregar un día organizado reemplaza los {n} tours de tu itinerario.',
    'Your itinerary is {day}, a ready-made day.': 'Tu itinerario es {day}, un día organizado.',
    'Your itinerary holds {n} ready-made days.': 'Tu itinerario tiene {n} días organizados.',
    'Includes the tour in your itinerary, as one day.': 'Incluye el tour de tu itinerario, en un solo día.',
    'Includes both tours in your itinerary, as one day.': 'Incluye los dos tours de tu itinerario, en un solo día.',
    'Includes the {n} tours in your itinerary, as one day.': 'Incluye los {n} tours de tu itinerario, en un solo día.',
    'Replaces {tours} in your itinerary.': 'Reemplaza {tours} en tu itinerario.', 'and': 'y', 'in one day': 'en un día',
    'Add this day': 'Agregar este día',
    'Adding a single tour replaces your ready-made day.': 'Agregar un tour suelto reemplaza tu día organizado.',
    'Adding a single tour replaces your ready-made days.': 'Agregar un tour suelto reemplaza tus días organizados.',
    // Food stops (shown once lib/eats has any)
    'A Taste of the Island': 'Un sabor de la isla', 'Free stop': 'Parada gratis', 'Choose a tour': 'Elige un tour', 'Day is full': 'Día lleno',
    'Off your route': 'Fuera de tu ruta', '✓ On your route': '✓ En tu ruta', '+ Add to itinerary': '+ Agregar al itinerario',
    'Food stops': 'Paradas para comer', 'free': 'gratis',
    'Free roadside stops, your driver builds them into your route. They ride along your tours and stay near them, so no stop adds a drive to the day.': 'Paradas gratis en el camino: tu conductor las incluye en tu ruta. Quedan de paso y cerca de tus tours, así que ninguna parada suma un trayecto al día.',
    // Navigation and search
    'Resorts · airport transfers': 'Resorts · traslados de aeropuerto', 'Airport transfer from': 'Traslado desde el aeropuerto', 'Tours': 'Tours',
    'Results': 'Resultados', 'Tour': 'Tour', 'No destinations found': 'No se encontraron destinos', 'Start your search': 'Empieza a buscar',
    'Transfers': 'Traslados', 'Trip': 'Viaje', 'Where to?': '¿A dónde vas?', 'Search': 'Buscar', 'Your itinerary': 'Tu itinerario', 'Currency': 'Moneda',
    'Sign in': 'Iniciar sesión',
    // Explore
    'The Dominican Republic, beyond the resort': 'La República Dominicana, más allá del resort',
    'Puerto Plata tours and day trips': 'Tours y excursiones de un día en Puerto Plata',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing or by where you are staying.': 'Todos los tours que vendemos, privados para tu grupo, con la recogida en tu hotel o en la terminal de cruceros incluida en el precio. Filtra por lo que quieras hacer o por dónde te hospedas.',
    'Search experiences...': 'Buscar experiencias...', 'Where are you staying?': '¿Dónde te hospedas?', 'Staying in': 'Me hospedo en',
    'Clear filters': 'Borrar filtros',
    // Tour pages and cards
    'New': 'Nuevo', 'Not booked online from': 'Sin reserva en línea desde', 'Added': 'Agregado', 'Get a price': 'Pedir precio',
    'Book this instead': 'Cambiar por este', 'In your trip': 'En tu viaje', 'Not taking bookings right now.': 'Por ahora no acepta reservas.',
    'See other tours': 'Ver otros tours', 'Price by where you stay': 'Precio según tu alojamiento', 'Full policy': 'Política completa',
    'All details, ages and what to bring': 'Todos los detalles, edades y qué llevar', 'All details and ages': 'Todos los detalles y edades', 'All details and what to bring': 'Todos los detalles y qué llevar', 'All details': 'Todos los detalles',
    'No comments yet. Be the first below.': 'Aún no hay comentarios. Deja el primero abajo.', 'Replaces your day': 'Reemplaza tu día',
    'Another day': 'Otro día',
    // Where the guest is staying (the price line and the area sheet)
    'Change': 'Cambiar', 'where you are staying': 'tu alojamiento', 'to': 'a', 'by where you stay': 'según tu alojamiento',
    'See your price': 'Ver tu precio', 'choose where you are staying': 'elige dónde te hospedas',
    'Staying in Puerto Plata': 'Te hospedas en Puerto Plata',
    'Tap your area to add it at that price.': 'Toca tu zona para agregarlo a ese precio.',
    'Nothing is charged until you pay at checkout.': 'No se cobra nada hasta que pagues al finalizar la reserva.',
    'Staying elsewhere? Email': '¿Te hospedas en otro lugar? Escribe a', 'for a price.': 'para pedir un precio.',
    'Not booked online': 'Sin reserva en línea',
    // Itinerary and checkout
    'Your trip': 'Tu viaje', 'guest': 'huésped', 'guests': 'huéspedes', 'full policy': 'política completa',
    // Footer
    'Discover the Dominican Republic beyond the resort. Private airport rides and tours, run with the people who know it best.': 'Descubre la República Dominicana más allá del resort. Traslados privados de aeropuerto y tours, de la mano de quienes mejor la conocen.',
    'Contact us': 'Contáctanos', 'Partner with us': 'Colabora con nosotros', 'Social media': 'Redes sociales',
    // Tours (lib/catalogue.ts): titles
    'Puerto Plata City Tour with Lunch': 'Tour por la ciudad de Puerto Plata con almuerzo',
    'Puerto Plata City Tour + Cable Car': 'Tour por la ciudad de Puerto Plata + teleférico',
    'ATV Trail Ride in Puerto Plata': 'Ruta en cuatrimoto por Puerto Plata',
    'Damajagua Falls: Climb, Jump & Slide': 'Cascadas de Damajagua: sube, salta y deslízate',
    'Countryside Buggy Ride for Two': 'Paseo en buggy por el campo para dos',
    'Puerto Plata City Tour': 'Tour por la ciudad de Puerto Plata',
    'Puerto Plata City Tour + Zip Line': 'Tour por la ciudad de Puerto Plata + tirolesa',
    'Monkey Park & Plantation': 'Parque de monos y plantación',
    'Cable Car to Mount Isabel de Torres': 'Teleférico a la Loma Isabel de Torres',
    'Puerto Plata City Tour + Double ATV': 'Tour por la ciudad de Puerto Plata + cuatrimoto doble',
    'Damajagua Falls, Zip Line & Lunch': 'Cascadas de Damajagua, tirolesa y almuerzo',
    'Damajagua Falls + Double ATV': 'Cascadas de Damajagua + cuatrimoto doble',
    'Damajagua Falls + Puerto Plata City Tour': 'Cascadas de Damajagua + tour por la ciudad de Puerto Plata',
    // Tours: the story row's labels (components/ReelStories storyLabel drops a closing " in <Place>" or " from <Place>"), and the durations
    'ATV Trail Ride': 'Ruta en cuatrimoto', '2 hrs': '2 horas', '3 hrs': '3 horas', '4 hrs': '4 horas', '5 hrs': '5 horas',
    // Tours: descriptions
    'The fortress, the Amber Museum and the old town, rum, cigar and chocolate stops, then a sit-down Dominican lunch with time to enjoy it.': 'La fortaleza, el Museo del Ámbar y el casco antiguo, paradas de ron, cigarros y chocolate, y luego un almuerzo dominicano servido a la mesa, con tiempo para disfrutarlo.',
    "The old town's fortress, amber and cathedral, then the cable car up Mount Isabel de Torres to the Christ statue and the whole bay below.": 'La fortaleza, el ámbar y la catedral del casco antiguo, y luego el teleférico hasta la cima de la Loma Isabel de Torres, con la estatua del Cristo y toda la bahía a tus pies.',
    'A quad of your own on the dirt tracks, mud and river crossings in the countryside behind Puerto Plata, with a guide.': 'Tu propia cuatrimoto por caminos de tierra, barro y cruces de río en el campo detrás de Puerto Plata, con un guía.',
    'Climb the limestone canyon at Damajagua with a park guide, then come back down the falls by jumping into the pools and sliding the rock.': 'Sube por el cañón de piedra caliza de Damajagua con un guía del parque y luego baja por las cascadas saltando a las pozas y deslizándote por la roca.',
    'At the wheel of a two-seat buggy on the dirt roads and muddy tracks outside Puerto Plata, with a stop in the countryside on the way.': 'Al volante de un buggy de dos plazas por caminos de tierra y senderos embarrados a las afueras de Puerto Plata, con una parada en el campo durante la ruta.',
    'Rum, cigars and chocolate where they are made, the Amber Museum and the old town, then the pink street and Umbrella Street for photos.': 'Ron, cigarros y chocolate donde se elaboran, el Museo del Ámbar y el casco antiguo, y luego la calle rosada y la Calle de las Sombrillas para las fotos.',
    "The old town's landmarks with your own guide, then a zip line circuit over the green hills outside the city.": 'Los lugares emblemáticos del casco antiguo con tu propio guía, y luego un circuito de tirolesas sobre las colinas verdes a las afueras de la ciudad.',
    'Feed the monkeys and photograph them up close as they climb onto your hands, then walk the plantation and meet the other animals.': 'Da de comer a los monos y fotografíalos de cerca mientras se suben a tus manos, y luego recorre la plantación y conoce a los demás animales.',
    'Ride the cable car nearly 800 metres up Mount Isabel de Torres to the Christ statue, the botanical gardens and the view over Puerto Plata bay.': 'Sube en teleférico casi 800 metros por la Loma Isabel de Torres hasta la estatua del Cristo, el jardín botánico y la vista sobre la bahía de Puerto Plata.',
    'See the old town with your own guide, then ride the muddy trails outside the city two to a quad.': 'Conoce el casco antiguo con tu propio guía y luego recorre los senderos embarrados de las afueras, dos personas por cuatrimoto.',
    'Climb and slide the Damajagua waterfalls, fly a zip line circuit, then sit down to a Dominican meal, all in one half day.': 'Sube y deslízate por las cascadas de Damajagua, vuela por un circuito de tirolesas y luego siéntate a disfrutar de una comida dominicana, todo en medio día.',
    'The waterfalls of Damajagua first, then two of you share a quad on the trails outside Puerto Plata, in one five-hour outing.': 'Primero las cascadas de Damajagua y luego una cuatrimoto para dos por los senderos de las afueras de Puerto Plata, en una sola salida de cinco horas.',
    "Jump and slide the Damajagua waterfalls, then dry off on a drive through Puerto Plata's old town and its landmarks.": 'Salta y deslízate por las cascadas de Damajagua y luego sécate mientras recorres el casco antiguo de Puerto Plata y sus lugares emblemáticos.',
  },
  fr: {
    // The words the Dec 17 2026 walk found still in English on the translated pages: the home page's two buttons and price
    // line, the tour reel's facts, units and Next bar, the explore page's sentence, and the header's search and Who.
    'Book Your Airport Transfer': 'Réserver votre transfert aéroport',
    'Explore Experiences': 'Voir les expériences',
    'From {price}': 'À partir de {price}',
    'What\'s included': 'Ce qui est inclus',
    'What\'s included and ages': 'Ce qui est inclus et âges',
    'What\'s included and what to bring': 'Ce qui est inclus et quoi apporter',
    'What\'s included, ages and what to bring': 'Ce qui est inclus, âges et quoi apporter',
    'per person': 'par personne',
    'up to {n} people': 'jusqu’à {n} personnes',
    'Clips': 'Clips',
    'Next: {title}': 'Suivant : {title}',
    'Hotel or cruise terminal pickup': 'Prise en charge à l’hôtel ou au terminal de croisière',
    'Private air-conditioned vehicle': 'Véhicule privé climatisé',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing.': 'Toutes nos excursions, privées pour votre groupe, avec la prise en charge à votre hôtel ou au terminal de croisière comprise dans le prix. Filtrez selon vos envies.',
    'Language and currency': 'Langue et devise',
    'Every hotel and its fare': 'Tous les hôtels et leur tarif',
    'Private rides from four airports': 'Trajets privés depuis quatre aéroports',
    'We price your trip for this many.': 'Nous calculons votre voyage pour ce nombre de personnes.',
    'Featured': 'À la une',
    'Ages and fitness': 'Âge et condition physique',
    'Pickup': 'Prise en charge',
    'Price': 'Prix',
    'Cancellation': 'Annulation',
    'Send': 'Envoyer',
    'Fewer guests': 'Moins de personnes',
    'More guests': 'Plus de personnes',
    'Hotel pickup in {area}': 'Prise en charge à votre hôtel à {area}', 'Staying elsewhere?': 'Vous logez ailleurs ?',
    'Private, not pooled': 'Privé, jamais partagé', 'A person on email': 'Une vraie personne par e-mail', 'One price per vehicle': 'Un prix par véhicule', 'One fare for up to 4': 'Un seul tarif jusqu’à 4 personnes', 'Paid to the people who drive it': 'Payé à ceux qui vous conduisent',
    'Discover': 'Decouvrez', 'beyond the resort.': 'au-delà du resort.',
    'What is included': 'Ce qui est inclus', 'Not included': 'Non inclus',
    'What to bring': 'Quoi apporter', 'Good to know': 'Bon à savoir',
    'Popular destinations': 'Destinations populaires', 'Featured experiences': 'Experiences en vedette',
    'Pause destinations': 'Mettre en pause le carrousel des destinations', 'Play destinations': 'Relancer le carrousel des destinations', 'Previous destination': 'Destination précédente', 'Next destination': 'Destination suivante', '{n} tours': '{n} excursions', '1 tour': '1 excursion',
    'View all': 'Voir tout', 'Curated for you': 'Selectionne pour vous',
    'More experiences': 'Plus d\'expériences', 'See all experiences': 'Voir toutes les expériences', 'Trending Now': 'Tendance maintenant',
    'All experiences': 'Toutes les expériences', 'Load more': 'Charger plus',
    'Add to Trip': 'Ajouter au voyage', '✓ Added': '✓ Ajouté', '✓ In Trip': '✓ Dans le voyage',
    'Saved': 'Favoris', 'Explore': 'Explorer', 'Profile': 'Profil', 'Itinerary': 'Itinéraire', 'Checkout': 'Payer',
    'Search destinations': 'Rechercher des destinations', 'Search destinations, activities...': 'Rechercher des destinations, activites...',
    '/person': '/personne', 'From': 'À partir de',
    'Food & Culture': 'Nourriture et culture',
    'Your Itinerary': 'Votre itinéraire', 'Remove': 'Supprimer',
    'Review your trip': 'Revoir votre voyage', 'Your details': 'Vos coordonnées', 'Payment': 'Paiement',
    'First Name': 'Prenom', 'Last Name': 'Nom', 'Email': 'E-mail', 'Phone': 'Telephone', 'Country': 'Pays',
    'Number of guests': 'Nombre d\'invites', 'Trip date': 'Date du voyage',
    'Order Summary': 'Résumé de la commande', 'Total': 'Total',
    'Booking Confirmed': 'Reservation confirmee',
    'When': 'Quand', 'Where': 'Où', 'Who': 'Qui', 'Guests': 'Invités', 'Any dates': 'Toutes les dates',
    'Comments': 'Commentaires', 'Reply': 'Répondre', 'Contact Us': 'Contactez-nous',
    'Why MAPL Tours Dominican Republic': 'Pourquoi MAPL Tours Dominican Republic',
    'The authenticity of local culture.': 'L’authenticité de la culture locale.', 'Booked in minutes, run by a local partner.': 'Réservé en quelques minutes, assuré par un partenaire local.',
    'The comfort of a private driver.': 'Le confort d\'un chauffeur privé.',
    // Categories
    'Adventure': 'Aventure', 'Nature': 'Nature', 'Music': 'Musique', 'Food': 'Gastronomie', 'Culture': 'Culture', 'Water': 'Nautique',
    // Tags
    'Cliff Diving': 'Plongeon de Falaise', 'Sunset': 'Coucher de Soleil', 'Live Music': 'Musique Live',
    'Hiking': 'Randonnee', 'Coffee': 'Cafe', 'Sunrise': 'Lever du Soleil',
    'Cooking Class': 'Cours de Cuisine', 'Beach': 'Plage',
    'Waterfalls': 'Cascades', 'Swimming': 'Baignade',
    'Heritage': 'Patrimoine', 'Fishing': 'Peche', 'Local Life': 'Vie Locale',
    'River': 'Riviere', 'Scenic': 'Panoramique', 'Snorkeling': 'Plongee', 'Rum Punch': 'Punch au Rhum',
    'Street Food': 'Cuisine de Rue', 'Markets': 'Marches', 'Local Eats': 'Cuisine Locale',
    'Cliff Jumping': 'Saut de Falaise', 'Swimming Holes': 'Trous de Baignade', 'Viral on TikTok': 'Viral sur TikTok',
    'Bioluminescence': 'Bioluminescence', 'Night Tour': 'Tour Nocturne', 'Bucket List': 'Liste de Reves',
    'Zipline': 'Tyrolienne', 'Drumming': 'Percussion',
    'Waterfall': 'Cascade', 'Cave Swimming': 'Baignade en Grotte', 'Hidden Gem': 'Joyau Cache',
    'Ice Cream': 'Glace', 'History': 'Histoire', 'Rum Tasting': 'Degustation de Rhum',
    // Footer
    'Recommended on': 'Recommande sur', 'Excellent': 'Excellent',
    'Airport transfers': 'Transferts aéroport', 'All airport transfers': 'Tous les transferts', 'Book with your AI assistant': 'Réservez avec votre assistant IA', 'Company': 'Entreprise', 'Resources': 'Ressources', 'Destinations': 'Destinations', 'Connect': 'Suivez-nous', 'Find us on': 'Retrouvez-nous sur',
    'About': 'À propos', 'Careers': 'Carrières', 'Press': 'Presse', 'Blog': 'Blog',
    'Help Center': 'Centre d\'aide', 'Safety': 'Sécurité', 'Accessibility': 'Accessibilité', 'Gift Cards': 'Cartes Cadeaux',
    // The cookie question (components/ConsentPrompt), asked first of visitors in the UK, the EU and the EEA.
    "Can we use cookies from Google, Meta and Hotjar to see how people use the site, measure our ads, and show our ads to people who have visited? Booking works the same either way.": "Pouvons-nous utiliser des cookies de Google, Meta et Hotjar pour voir comment le site est utilisé, mesurer nos publicités et les montrer aux personnes qui ont visité le site ? La réservation fonctionne de la même façon dans les deux cas.", "They are on now.": "Ils sont actuellement activés.", "They are off now.": "Ils sont actuellement désactivés.", "No thanks": "Non merci", "Yes, that’s fine": "Oui, d’accord", "Close": "Fermer", "Cookie choice": "Choix des cookies", "Measurement and advertising cookies are off, because your browser asks sites not to track you. There is nothing to choose here.": "Les cookies de mesure et de publicité sont désactivés, car votre navigateur demande aux sites de ne pas vous suivre. Il n’y a rien à choisir ici.",
    'Privacy Policy': 'Politique de confidentialité', 'Terms of Service': 'Conditions d\'utilisation', 'Cookie Preferences': 'Préférences de cookies',
    'All rights reserved.': 'Tous droits réservés.',
    'Full day': 'Journée complète',
    // Dominican Republic: the home page
    'Discover the': 'Découvrez la', 'Dominican Republic': 'République dominicaine',
    'Private airport rides and tours, run with the people who know the country best.': 'Transferts aéroport privés et excursions, avec ceux qui connaissent le mieux le pays.',
    'Watch the tours': 'Les excursions en vidéo', 'Most booked': 'Le plus réservé', 'more': 'de plus',
    'Local drivers and guides': 'Chauffeurs et guides locaux', 'Flexible cancellation': 'Annulation flexible',
    // Ready-made days (the home page rail and the itinerary)
    'Ready-made days': 'Journées clés en main', 'Whole days, already planned': 'Des journées entières, déjà organisées',
    'Two or three experiences run back to back, in the right order, driven door to door. Book a ready-made day or build your own, you decide.': 'Deux ou trois expériences enchaînées, dans le bon ordre, avec transport de porte à porte. Réservez une journée clé en main ou composez la vôtre, c’est vous qui choisissez.',
    'Adding a ready-made day replaces {tour} in your itinerary.': 'Ajouter une journée clé en main remplace {tour} dans votre itinéraire.',
    'Adding a ready-made day replaces the {n} tours in your itinerary.': 'Ajouter une journée clé en main remplace les {n} excursions de votre itinéraire.',
    'Your itinerary is {day}, a ready-made day.': 'Votre itinéraire est {day}, une journée clé en main.',
    'Your itinerary holds {n} ready-made days.': 'Votre itinéraire compte {n} journées clés en main.',
    'Includes the tour in your itinerary, as one day.': 'Comprend l’excursion de votre itinéraire, en une seule journée.',
    'Includes both tours in your itinerary, as one day.': 'Comprend les deux excursions de votre itinéraire, en une seule journée.',
    'Includes the {n} tours in your itinerary, as one day.': 'Comprend les {n} excursions de votre itinéraire, en une seule journée.',
    'Replaces {tours} in your itinerary.': 'Remplace {tours} dans votre itinéraire.', 'and': 'et', 'in one day': 'en une journée',
    'Add this day': 'Ajouter cette journée',
    'Adding a single tour replaces your ready-made day.': 'Ajouter une excursion seule remplace votre journée clé en main.',
    'Adding a single tour replaces your ready-made days.': 'Ajouter une excursion seule remplace vos journées clés en main.',
    // Food stops (shown once lib/eats has any)
    'A Taste of the Island': 'Un goût de l’île', 'Free stop': 'Arrêt gratuit', 'Choose a tour': 'Choisissez une excursion',
    'Day is full': 'Journée pleine', 'Off your route': 'Hors de votre parcours', '✓ On your route': '✓ Sur votre parcours',
    '+ Add to itinerary': '+ Ajouter à l’itinéraire', 'Food stops': 'Arrêts gourmands', 'free': 'gratuits',
    'Free roadside stops, your driver builds them into your route. They ride along your tours and stay near them, so no stop adds a drive to the day.': 'Des arrêts gratuits en chemin, que votre chauffeur intègre à votre parcours. Ils se trouvent sur le trajet de vos excursions et tout près, donc aucun arrêt n’ajoute de route à la journée.',
    // Navigation and search
    'Secure checkout': 'Paiement sécurisé', 'Resorts · airport transfers': 'Hôtels · transferts aéroport',
    'Airport transfer from': 'Transfert depuis l’aéroport', 'Tours': 'Excursions', 'Results': 'Résultats', 'Tour': 'Excursion',
    'No destinations found': 'Aucune destination trouvée', 'Start your search': 'Lancez votre recherche', 'Transfers': 'Transferts', 'Trip': 'Voyage',
    'Where to?': 'Où allez-vous ?', 'Search': 'Rechercher', 'Your itinerary': 'Votre itinéraire', 'Currency': 'Devise', 'Sign in': 'Se connecter',
    // Explore
    'The Dominican Republic, beyond the resort': 'La République dominicaine, au-delà du resort',
    'Puerto Plata tours and day trips': 'Excursions et sorties d’une journée à Puerto Plata',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing or by where you are staying.': 'Toutes nos excursions, privées pour votre groupe, avec la prise en charge à votre hôtel ou au terminal de croisière comprise dans le prix. Filtrez selon vos envies ou selon votre lieu de séjour.',
    'Search experiences...': 'Rechercher des expériences...', 'Where are you staying?': 'Où séjournez-vous ?', 'Staying in': 'Je séjourne à',
    'Clear filters': 'Effacer les filtres',
    // Tour pages and cards
    'New': 'Nouveau', 'Not booked online from': 'Pas de réservation en ligne depuis', 'Added': 'Ajouté', 'Get a price': 'Demander un prix',
    'Book this instead': 'Remplacer par celle-ci', 'In your trip': 'Dans votre voyage',
    'Not taking bookings right now.': 'Réservations suspendues pour le moment.', 'See other tours': 'Voir d’autres excursions',
    'Price by where you stay': 'Prix selon votre lieu de séjour', 'Full policy': 'Conditions complètes',
    'All details, ages and what to bring': 'Tous les détails, âges et quoi apporter', 'All details and ages': 'Tous les détails et âges', 'All details and what to bring': 'Tous les détails et quoi apporter', 'All details': 'Tous les détails',
    'No comments yet. Be the first below.': 'Aucun commentaire pour l’instant. Laissez le premier ci-dessous.',
    'Replaces your day': 'Remplace votre journée', 'Another day': 'Un autre jour',
    // Where the guest is staying (the price line and the area sheet)
    'Change': 'Modifier', 'where you are staying': 'votre lieu de séjour', 'to': 'à', 'by where you stay': 'selon votre lieu de séjour',
    'See your price': 'Voir votre prix', 'choose where you are staying': 'choisissez votre lieu de séjour',
    'Staying in Puerto Plata': 'Vous séjournez à Puerto Plata', 'Tap your area to add it at that price.': 'Touchez votre zone pour l’ajouter à ce prix.',
    'Nothing is charged until you pay at checkout.': 'Rien n’est débité avant votre paiement final.',
    'Staying elsewhere? Email': 'Vous séjournez ailleurs ? Écrivez à', 'for a price.': 'pour obtenir un prix.',
    'Not booked online': 'Pas de réservation en ligne',
    // Itinerary and checkout
    'Subtotal': 'Sous-total', 'Continue to checkout': 'Passer au paiement',
    'Flexible cancellation within 48 hrs of booking': 'Annulation flexible dans les 48 h suivant la réservation',
    'Your trip': 'Votre voyage', 'guest': 'personne', 'guests': 'personnes', 'Back': 'Retour', 'Payment Details': 'Informations de paiement',
    'Processing...': 'Traitement en cours...', 'Complete Booking': 'Finaliser la réservation', 'Encrypted & secure': 'Chiffré et sécurisé',
    'full policy': 'conditions complètes',
    // Footer
    'Discover the Dominican Republic beyond the resort. Private airport rides and tours, run with the people who know it best.': 'Découvrez la République dominicaine au-delà du resort. Transferts aéroport privés et excursions, avec ceux qui la connaissent le mieux.',
    'Contact us': 'Nous contacter', 'Partner with us': 'Devenir partenaire', 'Social media': 'Réseaux sociaux',
    // Tours (lib/catalogue.ts): titles
    'Puerto Plata City Tour with Lunch': 'Visite de Puerto Plata avec déjeuner',
    'Puerto Plata City Tour + Cable Car': 'Visite de Puerto Plata + téléphérique',
    'ATV Trail Ride in Puerto Plata': 'Randonnée en quad à Puerto Plata',
    'Damajagua Falls: Climb, Jump & Slide': 'Cascades de Damajagua : grimpez, sautez et glissez',
    'Countryside Buggy Ride for Two': 'Balade en buggy à la campagne pour deux',
    'Puerto Plata City Tour': 'Visite de Puerto Plata',
    'Puerto Plata City Tour + Zip Line': 'Visite de Puerto Plata + tyrolienne',
    'Monkey Park & Plantation': 'Parc aux singes et plantation',
    'Cable Car to Mount Isabel de Torres': 'Téléphérique jusqu’au mont Isabel de Torres',
    'Puerto Plata City Tour + Double ATV': 'Visite de Puerto Plata + quad en duo',
    'Damajagua Falls, Zip Line & Lunch': 'Cascades de Damajagua, tyrolienne et déjeuner',
    'Damajagua Falls + Double ATV': 'Cascades de Damajagua + quad en duo',
    'Damajagua Falls + Puerto Plata City Tour': 'Cascades de Damajagua + visite de Puerto Plata',
    // Tours: the story row's labels (components/ReelStories storyLabel drops a closing " in <Place>" or " from <Place>"), and the durations
    'ATV Trail Ride': 'Randonnée en quad', '2 hrs': '2 h', '3 hrs': '3 h', '4 hrs': '4 h', '5 hrs': '5 h',
    // Tours: descriptions
    'The fortress, the Amber Museum and the old town, rum, cigar and chocolate stops, then a sit-down Dominican lunch with time to enjoy it.': 'La forteresse, le musée de l’Ambre et la vieille ville, des arrêts rhum, cigares et chocolat, puis un déjeuner dominicain servi à table, avec le temps de l’apprécier.',
    "The old town's fortress, amber and cathedral, then the cable car up Mount Isabel de Torres to the Christ statue and the whole bay below.": 'La forteresse, l’ambre et la cathédrale de la vieille ville, puis le téléphérique jusqu’au sommet du mont Isabel de Torres, avec la statue du Christ et toute la baie à vos pieds.',
    'A quad of your own on the dirt tracks, mud and river crossings in the countryside behind Puerto Plata, with a guide.': 'Votre propre quad, sur les pistes de terre, dans la boue et à travers les rivières de la campagne derrière Puerto Plata, avec un guide.',
    'Climb the limestone canyon at Damajagua with a park guide, then come back down the falls by jumping into the pools and sliding the rock.': 'Remontez le canyon calcaire de Damajagua avec un guide du parc, puis redescendez les cascades en sautant dans les bassins et en glissant sur la roche.',
    'At the wheel of a two-seat buggy on the dirt roads and muddy tracks outside Puerto Plata, with a stop in the countryside on the way.': 'Au volant d’un buggy biplace sur les chemins de terre et les pistes boueuses autour de Puerto Plata, avec un arrêt à la campagne en chemin.',
    'Rum, cigars and chocolate where they are made, the Amber Museum and the old town, then the pink street and Umbrella Street for photos.': 'Le rhum, les cigares et le chocolat là où on les fabrique, le musée de l’Ambre et la vieille ville, puis la rue rose et la rue des Parapluies pour les photos.',
    "The old town's landmarks with your own guide, then a zip line circuit over the green hills outside the city.": 'Les incontournables de la vieille ville avec votre propre guide, puis un parcours de tyroliennes au-dessus des collines verdoyantes autour de la ville.',
    'Feed the monkeys and photograph them up close as they climb onto your hands, then walk the plantation and meet the other animals.': 'Nourrissez les singes et photographiez-les de près quand ils grimpent sur vos mains, puis parcourez la plantation et allez voir les autres animaux.',
    'Ride the cable car nearly 800 metres up Mount Isabel de Torres to the Christ statue, the botanical gardens and the view over Puerto Plata bay.': 'Montez en téléphérique à près de 800 mètres sur le mont Isabel de Torres, jusqu’à la statue du Christ, au jardin botanique et à la vue sur la baie de Puerto Plata.',
    'See the old town with your own guide, then ride the muddy trails outside the city two to a quad.': 'Découvrez la vieille ville avec votre propre guide, puis parcourez les pistes boueuses autour de la ville, à deux par quad.',
    'Climb and slide the Damajagua waterfalls, fly a zip line circuit, then sit down to a Dominican meal, all in one half day.': 'Grimpez et glissez aux cascades de Damajagua, filez sur un parcours de tyroliennes, puis attablez-vous pour un repas dominicain, le tout en une demi-journée.',
    'The waterfalls of Damajagua first, then two of you share a quad on the trails outside Puerto Plata, in one five-hour outing.': 'D’abord les cascades de Damajagua, puis un quad pour deux sur les pistes autour de Puerto Plata, en une seule sortie de cinq heures.',
    "Jump and slide the Damajagua waterfalls, then dry off on a drive through Puerto Plata's old town and its landmarks.": 'Sautez et glissez aux cascades de Damajagua, puis séchez-vous en parcourant la vieille ville de Puerto Plata et ses monuments.',
  },
  de: {
    // The words the Dec 17 2026 walk found still in English on the translated pages: the home page's two buttons and price
    // line, the tour reel's facts, units and Next bar, the explore page's sentence, and the header's search and Who.
    'Book Your Airport Transfer': 'Flughafentransfer buchen',
    'Explore Experiences': 'Erlebnisse entdecken',
    'From {price}': 'Ab {price}',
    'What\'s included': 'Was enthalten ist',
    'What\'s included and ages': 'Leistungen und Alter',
    'What\'s included and what to bring': 'Leistungen und was Sie mitbringen',
    'What\'s included, ages and what to bring': 'Leistungen, Alter und was Sie mitbringen',
    'per person': 'pro Person',
    'up to {n} people': 'bis zu {n} Personen',
    'Clips': 'Clips',
    'Next: {title}': 'Weiter: {title}',
    'Hotel or cruise terminal pickup': 'Abholung am Hotel oder Kreuzfahrtterminal',
    'Private air-conditioned vehicle': 'Privates, klimatisiertes Fahrzeug',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing.': 'Alle Touren, die wir anbieten, privat für Ihre Gruppe, inklusive Abholung an Ihrem Hotel oder am Kreuzfahrtterminal. Filtern Sie nach dem, worauf Sie Lust haben.',
    'Language and currency': 'Sprache und Währung',
    'Every hotel and its fare': 'Alle Hotels mit Preis',
    'Private rides from four airports': 'Private Fahrten ab vier Flughäfen',
    'We price your trip for this many.': 'Wir berechnen Ihre Reise für diese Personenzahl.',
    'Featured': 'Empfohlen',
    'Ages and fitness': 'Alter und Fitness',
    'Pickup': 'Abholung',
    'Price': 'Preis',
    'Cancellation': 'Stornierung',
    'Send': 'Senden',
    'Fewer guests': 'Weniger Gäste',
    'More guests': 'Mehr Gäste',
    'Hotel pickup in {area}': 'Abholung vom Hotel in {area}', 'Staying elsewhere?': 'Woanders untergebracht?',
    'Private, not pooled': 'Privat, nie geteilt', 'A person on email': 'Ein Mensch per E-Mail', 'One price per vehicle': 'Ein Preis pro Fahrzeug', 'One fare for up to 4': 'Ein Preis für bis zu 4 Personen', 'Paid to the people who drive it': 'Bezahlt an die, die Sie fahren',
    'Discover': 'Entdecken Sie', 'beyond the resort.': 'jenseits des Resorts.',
    'What is included': 'Was enthalten ist', 'Not included': 'Nicht enthalten',
    'What to bring': 'Was mitbringen', 'Good to know': 'Gut zu wissen',
    'Popular destinations': 'Beliebte Reiseziele', 'Featured experiences': 'Ausgewahlte Erlebnisse',
    'Pause destinations': 'Reiseziel-Karussell anhalten', 'Play destinations': 'Reiseziel-Karussell starten', 'Previous destination': 'Vorheriges Reiseziel', 'Next destination': 'Nächstes Reiseziel', '{n} tours': '{n} Touren', '1 tour': '1 Tour',
    'View all': 'Alle anzeigen', 'Add to Trip': 'Zur Reise hinzufügen',
    'Saved': 'Gemerkt', 'Explore': 'Erkunden', 'Checkout': 'Bezahlen', 'Search destinations': 'Reiseziele suchen',
    '/person': '/Person', 'From': 'Ab', 'Itinerary': 'Reiseplan',
    'Your details': 'Ihre Daten', 'Payment': 'Zahlung', 'Total': 'Gesamt',
    'When': 'Wann', 'Where': 'Wo', 'Who': 'Wer', 'Guests': 'Gäste',
    'Comments': 'Kommentare', 'Contact Us': 'Kontaktieren Sie uns',
    // Categories
    'Adventure': 'Abenteuer', 'Nature': 'Natur', 'Music': 'Musik', 'Food': 'Essen', 'Culture': 'Kultur', 'Water': 'Wasser',
    // Tags
    'Cliff Diving': 'Klippenspringen', 'Sunset': 'Sonnenuntergang', 'Live Music': 'Live-Musik',
    'Hiking': 'Wandern', 'Coffee': 'Kaffee', 'Sunrise': 'Sonnenaufgang',
    'Cooking Class': 'Kochkurs', 'Beach': 'Strand',
    'Waterfalls': 'Wasserfalle', 'Swimming': 'Schwimmen',
    'Heritage': 'Kulturerbe', 'Fishing': 'Angeln', 'Local Life': 'Lokales Leben',
    'River': 'Fluss', 'Scenic': 'Landschaftlich', 'Snorkeling': 'Schnorcheln', 'Rum Punch': 'Rum Punch',
    'Street Food': 'Street Food', 'Markets': 'Markte', 'Local Eats': 'Lokale Kuche',
    'Cliff Jumping': 'Klippenspringen', 'Swimming Holes': 'Badestellen', 'Viral on TikTok': 'Viral auf TikTok',
    'Bioluminescence': 'Biolumineszenz', 'Night Tour': 'Nachttour', 'Bucket List': 'Wunschliste',
    'Zipline': 'Seilrutsche', 'Drumming': 'Trommeln',
    'Waterfall': 'Wasserfall', 'Cave Swimming': 'Hohlenschwimmen', 'Hidden Gem': 'Geheimtipp',
    'Ice Cream': 'Eis', 'History': 'Geschichte', 'Rum Tasting': 'Rum-Verkostung',
    // Footer
    'Recommended on': 'Empfohlen auf', 'Excellent': 'Ausgezeichnet',
    'Airport transfers': 'Flughafentransfers', 'All airport transfers': 'Alle Transfers', 'Book with your AI assistant': 'Mit Ihrem KI-Assistenten buchen', 'Company': 'Unternehmen', 'Resources': 'Ressourcen', 'Destinations': 'Reiseziele', 'Connect': 'Verbinden', 'Find us on': 'Finden Sie uns auf',
    'About': 'Über uns', 'Careers': 'Karriere', 'Press': 'Presse', 'Blog': 'Blog',
    'Help Center': 'Hilfezentrum', 'Safety': 'Sicherheit', 'Accessibility': 'Barrierefreiheit', 'Gift Cards': 'Geschenkkarten',
    // The cookie question (components/ConsentPrompt), asked first of visitors in the UK, the EU and the EEA.
    "Can we use cookies from Google, Meta and Hotjar to see how people use the site, measure our ads, and show our ads to people who have visited? Booking works the same either way.": "Dürfen wir Cookies von Google, Meta und Hotjar verwenden, um zu sehen, wie die Website genutzt wird, unsere Anzeigen zu messen und sie Personen zu zeigen, die die Website besucht haben? Die Buchung funktioniert in beiden Fällen gleich.", "They are on now.": "Die Cookies sind derzeit eingeschaltet.", "They are off now.": "Die Cookies sind derzeit ausgeschaltet.", "No thanks": "Nein danke", "Yes, that’s fine": "Ja, einverstanden", "Close": "Schließen", "Cookie choice": "Cookie-Auswahl", "Measurement and advertising cookies are off, because your browser asks sites not to track you. There is nothing to choose here.": "Mess- und Werbe-Cookies sind ausgeschaltet, weil Ihr Browser Websites bittet, Sie nicht zu verfolgen. Hier gibt es nichts zu wählen.",
    'Privacy Policy': 'Datenschutz', 'Terms of Service': 'Nutzungsbedingungen', 'Cookie Preferences': 'Cookie-Einstellungen',
    'All rights reserved.': 'Alle Rechte vorbehalten.',
    'Full day': 'Ganzer Tag',
    // Dominican Republic: the home page
    'Discover the': 'Entdecken Sie die', 'Dominican Republic': 'Dominikanische Republik',
    'Private airport rides and tours, run with the people who know the country best.': 'Touren und private Flughafentransfers, gemeinsam mit den Menschen, die das Land am besten kennen.',
    'More experiences': 'Weitere Erlebnisse', 'See all experiences': 'Alle Erlebnisse ansehen',
    'Watch the tours': 'Die Touren im Video', 'Trending Now': 'Jetzt im Trend', 'Most booked': 'Meistgebucht', 'All experiences': 'Alle Erlebnisse',
    'Load more': 'Mehr laden', 'more': 'weitere', 'The authenticity of local culture.': 'Die Authentizität der lokalen Kultur.', 'Booked in minutes, run by a local partner.': 'In wenigen Minuten gebucht, durchgeführt von einem lokalen Partner.',
    'The comfort of a private driver.': 'Der Komfort eines privaten Fahrers.', 'Local drivers and guides': 'Fahrer und Guides von hier',
    'Flexible cancellation': 'Flexible Stornierung',
    // Ready-made days (the home page rail and the itinerary)
    'Ready-made days': 'Fertig geplante Tage', 'Whole days, already planned': 'Ganze Tage, schon geplant',
    'Two or three experiences run back to back, in the right order, driven door to door. Book a ready-made day or build your own, you decide.': 'Zwei oder drei Erlebnisse direkt nacheinander, in der richtigen Reihenfolge, mit Fahrt von Tür zu Tür. Buchen Sie einen fertig geplanten Tag oder stellen Sie Ihren eigenen zusammen, ganz wie Sie möchten.',
    'Adding a ready-made day replaces {tour} in your itinerary.': 'Ein fertig geplanter Tag ersetzt {tour} in Ihrem Reiseplan.',
    'Adding a ready-made day replaces the {n} tours in your itinerary.': 'Ein fertig geplanter Tag ersetzt die {n} Touren in Ihrem Reiseplan.',
    'Your itinerary is {day}, a ready-made day.': 'Ihr Reiseplan ist {day}, ein fertig geplanter Tag.',
    'Your itinerary holds {n} ready-made days.': 'Ihr Reiseplan enthält {n} fertig geplante Tage.',
    'Includes the tour in your itinerary, as one day.': 'Enthält die Tour aus Ihrem Reiseplan, als ein Tag.',
    'Includes both tours in your itinerary, as one day.': 'Enthält beide Touren aus Ihrem Reiseplan, als ein Tag.',
    'Includes the {n} tours in your itinerary, as one day.': 'Enthält die {n} Touren aus Ihrem Reiseplan, als ein Tag.',
    'Replaces {tours} in your itinerary.': 'Ersetzt {tours} in Ihrem Reiseplan.', 'and': 'und', 'in one day': 'an einem Tag',
    'Add this day': 'Diesen Tag hinzufügen', '✓ Added': '✓ Hinzugefügt', 'Remove': 'Entfernen',
    'Adding a single tour replaces your ready-made day.': 'Eine einzelne Tour ersetzt Ihren fertig geplanten Tag.',
    'Adding a single tour replaces your ready-made days.': 'Eine einzelne Tour ersetzt Ihre fertig geplanten Tage.',
    // Food stops (shown once lib/eats has any)
    'Food & Culture': 'Essen & Kultur', 'A Taste of the Island': 'Ein Geschmack der Insel', 'Free stop': 'Kostenloser Stopp',
    'Choose a tour': 'Tour wählen', 'Day is full': 'Tag ist voll', 'Off your route': 'Nicht auf Ihrer Route', '✓ On your route': '✓ Auf Ihrer Route',
    '+ Add to itinerary': '+ Zum Reiseplan hinzufügen', 'Food stops': 'Essensstopps', 'free': 'kostenlos',
    'Free roadside stops, your driver builds them into your route. They ride along your tours and stay near them, so no stop adds a drive to the day.': 'Kostenlose Stopps unterwegs, Ihr Fahrer baut sie in Ihre Route ein. Sie liegen auf dem Weg Ihrer Touren und in deren Nähe, daher verlängert kein Stopp die Fahrzeit des Tages.',
    // Navigation and search
    'Secure checkout': 'Sichere Bezahlung', 'Resorts · airport transfers': 'Resorts · Flughafentransfers',
    'Airport transfer from': 'Flughafentransfer ab', 'Tours': 'Touren', 'Results': 'Ergebnisse', 'Tour': 'Tour',
    'No destinations found': 'Keine Reiseziele gefunden', 'Start your search': 'Suche starten', 'Transfers': 'Transfers', 'Trip': 'Reise',
    'Where to?': 'Wohin?', 'Search': 'Suchen', 'Your itinerary': 'Ihr Reiseplan', 'Currency': 'Währung', 'Profile': 'Profil', 'Sign in': 'Anmelden',
    // Explore
    'The Dominican Republic, beyond the resort': 'Die Dominikanische Republik, jenseits des Resorts',
    'Puerto Plata tours and day trips': 'Touren und Tagesausflüge in Puerto Plata',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing or by where you are staying.': 'Alle Touren, die wir anbieten, privat für Ihre Gruppe, inklusive Abholung an Ihrem Hotel oder am Kreuzfahrtterminal. Filtern Sie nach dem, worauf Sie Lust haben, oder nach Ihrer Unterkunft.',
    'Search experiences...': 'Erlebnisse suchen...', 'Where are you staying?': 'Wo übernachten Sie?', 'Staying in': 'Unterkunft in',
    'Clear filters': 'Filter zurücksetzen',
    // Tour pages and cards
    'New': 'Neu', 'Not booked online from': 'Nicht online buchbar ab', 'Added': 'Hinzugefügt', 'Get a price': 'Preis anfragen',
    'Book this instead': 'Stattdessen buchen', 'In your trip': 'In Ihrer Reise', 'Not taking bookings right now.': 'Derzeit nicht buchbar.',
    'See other tours': 'Andere Touren ansehen', 'Price by where you stay': 'Preis je nach Unterkunft', 'Full policy': 'Vollständige Bedingungen',
    'All details, ages and what to bring': 'Alle Details, Alter und was Sie mitbringen', 'All details and ages': 'Alle Details und Alter', 'All details and what to bring': 'Alle Details und was Sie mitbringen', 'All details': 'Alle Details',
    'No comments yet. Be the first below.': 'Noch keine Kommentare. Schreiben Sie unten den ersten.',
    'Reply': 'Antworten', 'Replaces your day': 'Ersetzt Ihren Tag', 'Another day': 'Anderer Tag',
    // Where the guest is staying (the price line and the area sheet)
    'Change': 'Ändern', 'where you are staying': 'wo Sie übernachten', 'to': 'bis', 'by where you stay': 'je nach Unterkunft',
    'See your price': 'Ihren Preis sehen', 'choose where you are staying': 'wählen Sie, wo Sie übernachten',
    'Staying in Puerto Plata': 'Unterkunft in Puerto Plata',
    'Tap your area to add it at that price.': 'Tippen Sie auf Ihre Region, um die Tour zu diesem Preis hinzuzufügen.',
    'Nothing is charged until you pay at checkout.': 'Belastet wird erst, wenn Sie an der Kasse bezahlen.',
    'Staying elsewhere? Email': 'Sie übernachten woanders? Schreiben Sie an', 'for a price.': 'für ein Angebot.',
    'Not booked online': 'Nicht online buchbar',
    // Itinerary and checkout
    'Your Itinerary': 'Ihr Reiseplan', 'Subtotal': 'Zwischensumme', 'Continue to checkout': 'Weiter zur Kasse',
    'Flexible cancellation within 48 hrs of booking': 'Flexible Stornierung innerhalb von 48 Std. nach der Buchung',
    'Your trip': 'Ihre Reise', 'guest': 'Gast', 'guests': 'Gäste', 'Back': 'Zurück', 'Order Summary': 'Bestellübersicht', 'Trip date': 'Reisedatum',
    'Payment Details': 'Zahlungsdaten', 'Processing...': 'Wird verarbeitet...', 'Complete Booking': 'Buchung abschließen',
    'Encrypted & secure': 'Verschlüsselt und sicher', 'full policy': 'vollständige Bedingungen',
    // Footer
    'Discover the Dominican Republic beyond the resort. Private airport rides and tours, run with the people who know it best.': 'Entdecken Sie die Dominikanische Republik jenseits des Resorts. Touren und private Flughafentransfers, gemeinsam mit den Menschen, die sie am besten kennen.',
    'Contact us': 'Kontakt', 'Partner with us': 'Partner werden', 'Social media': 'Soziale Medien',
    // Tours (lib/catalogue.ts): titles
    'Puerto Plata City Tour with Lunch': 'Stadttour durch Puerto Plata mit Mittagessen',
    'Puerto Plata City Tour + Cable Car': 'Stadttour durch Puerto Plata + Seilbahn',
    'ATV Trail Ride in Puerto Plata': 'Quad-Tour in Puerto Plata',
    'Damajagua Falls: Climb, Jump & Slide': 'Wasserfälle von Damajagua: Klettern, Springen & Rutschen',
    'Countryside Buggy Ride for Two': 'Buggy-Tour übers Land zu zweit',
    'Puerto Plata City Tour': 'Stadttour durch Puerto Plata',
    'Puerto Plata City Tour + Zip Line': 'Stadttour durch Puerto Plata + Zipline',
    'Monkey Park & Plantation': 'Affenpark & Plantage',
    'Cable Car to Mount Isabel de Torres': 'Seilbahn auf den Berg Isabel de Torres',
    'Puerto Plata City Tour + Double ATV': 'Stadttour durch Puerto Plata + Quad zu zweit',
    'Damajagua Falls, Zip Line & Lunch': 'Wasserfälle von Damajagua, Zipline & Mittagessen',
    'Damajagua Falls + Double ATV': 'Wasserfälle von Damajagua + Quad zu zweit',
    'Damajagua Falls + Puerto Plata City Tour': 'Wasserfälle von Damajagua + Stadttour durch Puerto Plata',
    // Tours: the story row's labels (components/ReelStories storyLabel drops a closing " in <Place>" or " from <Place>"), and the durations
    'ATV Trail Ride': 'Quad-Tour', '2 hrs': '2 Std.', '3 hrs': '3 Std.', '4 hrs': '4 Std.', '5 hrs': '5 Std.',
    // Tours: descriptions
    'The fortress, the Amber Museum and the old town, rum, cigar and chocolate stops, then a sit-down Dominican lunch with time to enjoy it.': 'Die Festung, das Bernsteinmuseum und die Altstadt, Stopps für Rum, Zigarren und Schokolade, dann ein dominikanisches Mittagessen am Tisch, mit Zeit zum Genießen.',
    "The old town's fortress, amber and cathedral, then the cable car up Mount Isabel de Torres to the Christ statue and the whole bay below.": 'Festung, Bernstein und Kathedrale der Altstadt, dann mit der Seilbahn hinauf auf den Berg Isabel de Torres zur Christusstatue, die ganze Bucht unter Ihnen.',
    'A quad of your own on the dirt tracks, mud and river crossings in the countryside behind Puerto Plata, with a guide.': 'Ihr eigenes Quad über Feldwege und durch Schlamm und Flüsse im Hinterland von Puerto Plata, mit Guide.',
    'Climb the limestone canyon at Damajagua with a park guide, then come back down the falls by jumping into the pools and sliding the rock.': 'Klettern Sie mit einem Parkguide die Kalksteinschlucht von Damajagua hinauf und über die Wasserfälle wieder hinunter, mit Sprüngen in die Becken und Rutschpartien über den Fels.',
    'At the wheel of a two-seat buggy on the dirt roads and muddy tracks outside Puerto Plata, with a stop in the countryside on the way.': 'Am Steuer eines Zweisitzer-Buggys auf Feldwegen und schlammigen Pisten rund um Puerto Plata, mit einem Stopp auf dem Land unterwegs.',
    'Rum, cigars and chocolate where they are made, the Amber Museum and the old town, then the pink street and Umbrella Street for photos.': 'Rum, Zigarren und Schokolade dort, wo sie hergestellt werden, das Bernsteinmuseum und die Altstadt, dann die rosa Straße und die Regenschirmstraße für Fotos.',
    "The old town's landmarks with your own guide, then a zip line circuit over the green hills outside the city.": 'Die Sehenswürdigkeiten der Altstadt mit Ihrem eigenen Guide, dann ein Zipline-Parcours über die grünen Hügel vor der Stadt.',
    'Feed the monkeys and photograph them up close as they climb onto your hands, then walk the plantation and meet the other animals.': 'Füttern Sie die Affen und fotografieren Sie sie aus nächster Nähe, wenn sie auf Ihre Hände klettern, dann geht es durch die Plantage zu den anderen Tieren.',
    'Ride the cable car nearly 800 metres up Mount Isabel de Torres to the Christ statue, the botanical gardens and the view over Puerto Plata bay.': 'Mit der Seilbahn fast 800 Meter hinauf auf den Berg Isabel de Torres, zur Christusstatue, zum botanischen Garten und zum Blick über die Bucht von Puerto Plata.',
    'See the old town with your own guide, then ride the muddy trails outside the city two to a quad.': 'Erkunden Sie die Altstadt mit Ihrem eigenen Guide und fahren Sie dann zu zweit auf einem Quad über die schlammigen Pisten vor der Stadt.',
    'Climb and slide the Damajagua waterfalls, fly a zip line circuit, then sit down to a Dominican meal, all in one half day.': 'Die Wasserfälle von Damajagua hinaufklettern und hinunterrutschen, über einen Zipline-Parcours fliegen und sich dann zu einem dominikanischen Essen setzen, alles an einem halben Tag.',
    'The waterfalls of Damajagua first, then two of you share a quad on the trails outside Puerto Plata, in one five-hour outing.': 'Erst die Wasserfälle von Damajagua, dann zu zweit auf einem Quad über die Pisten vor Puerto Plata, alles in einem fünfstündigen Ausflug.',
    "Jump and slide the Damajagua waterfalls, then dry off on a drive through Puerto Plata's old town and its landmarks.": 'Springen und rutschen Sie an den Wasserfällen von Damajagua und werden Sie dann bei einer Fahrt durch die Altstadt von Puerto Plata und zu ihren Sehenswürdigkeiten wieder trocken.',
  },
  pt: {
    // The words the Dec 17 2026 walk found still in English on the translated pages: the home page's two buttons and price
    // line, the tour reel's facts, units and Next bar, the explore page's sentence, and the header's search and Who.
    'Book Your Airport Transfer': 'Reserve seu traslado do aeroporto',
    'Explore Experiences': 'Ver experiências',
    'From {price}': 'A partir de {price}',
    'What\'s included': 'O que está incluído',
    'What\'s included and ages': 'O que está incluído e idades',
    'What\'s included and what to bring': 'O que está incluído e o que levar',
    'What\'s included, ages and what to bring': 'O que está incluído, idades e o que levar',
    'per person': 'por pessoa',
    'up to {n} people': 'até {n} pessoas',
    'Clips': 'Clipes',
    'Next: {title}': 'Próximo: {title}',
    'Hotel or cruise terminal pickup': 'Busca no hotel ou no terminal de cruzeiros',
    'Private air-conditioned vehicle': 'Veículo privativo com ar-condicionado',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing.': 'Todos os passeios que vendemos, privativos para o seu grupo, com busca no seu hotel ou no terminal de cruzeiros incluída no preço. Filtre pelo que você tem vontade de fazer.',
    'Language and currency': 'Idioma e moeda',
    'Every hotel and its fare': 'Todos os hotéis e suas tarifas',
    'Private rides from four airports': 'Traslados privativos de quatro aeroportos',
    'We price your trip for this many.': 'Calculamos sua viagem para esse número de pessoas.',
    'Featured': 'Destaque',
    'Ages and fitness': 'Idade e preparo físico',
    'Pickup': 'Busca',
    'Price': 'Preço',
    'Cancellation': 'Cancelamento',
    'Send': 'Enviar',
    'Fewer guests': 'Menos hóspedes',
    'More guests': 'Mais hóspedes',
    'Hotel pickup in {area}': 'Busca no hotel em {area}', 'Staying elsewhere?': 'Hospedado em outro lugar?',
    'Private, not pooled': 'Privado, sem partilha', 'A person on email': 'Uma pessoa por e-mail', 'One price per vehicle': 'Um preço por veículo', 'One fare for up to 4': 'Uma tarifa para até 4 pessoas', 'Paid to the people who drive it': 'Pago a quem te leva',
    'Discover': 'Descubra', 'beyond the resort.': 'além do resort.',
    'What is included': 'O que está incluído', 'Not included': 'Não incluído',
    'What to bring': 'O que levar', 'Good to know': 'Bom saber',
    'Popular destinations': 'Destinos populares', 'Featured experiences': 'Experiencias em destaque',
    'Pause destinations': 'Pausar o carrossel de destinos', 'Play destinations': 'Retomar o carrossel de destinos', 'Previous destination': 'Destino anterior', 'Next destination': 'Próximo destino', '{n} tours': '{n} passeios', '1 tour': '1 passeio',
    'Add to Trip': 'Adicionar à viagem', 'Saved': 'Salvos', 'Explore': 'Explorar', 'Checkout': 'Finalizar',
    '/person': '/pessoa', 'From': 'A partir de', 'Itinerary': 'Roteiro',
    'When': 'Quando', 'Where': 'Onde', 'Who': 'Quem', 'Guests': 'Hóspedes',
    'Comments': 'Comentarios', 'Contact Us': 'Contate-nos',
    // Categories
    'Adventure': 'Aventura', 'Nature': 'Natureza', 'Music': 'Musica', 'Food': 'Gastronomia', 'Culture': 'Cultura', 'Water': 'Aquático',
    // Footer
    'Recommended on': 'Recomendado em', 'Excellent': 'Excelente',
    'Airport transfers': 'Traslados do aeroporto', 'All airport transfers': 'Todos os traslados', 'Book with your AI assistant': 'Reserve com seu assistente de IA', 'Company': 'Empresa', 'Resources': 'Recursos', 'Destinations': 'Destinos', 'Connect': 'Conectar', 'Find us on': 'Encontre-nos no',
    'About': 'Sobre', 'Careers': 'Carreiras', 'Press': 'Imprensa', 'Blog': 'Blog',
    'Help Center': 'Central de Ajuda', 'Safety': 'Segurança', 'Accessibility': 'Acessibilidade', 'Gift Cards': 'Cartões-presente',
    // The cookie question (components/ConsentPrompt), asked first of visitors in the UK, the EU and the EEA.
    "Can we use cookies from Google, Meta and Hotjar to see how people use the site, measure our ads, and show our ads to people who have visited? Booking works the same either way.": "Podemos usar cookies do Google, da Meta e do Hotjar para ver como o site é usado, medir nossos anúncios e mostrá-los a quem já visitou o site? A reserva funciona da mesma forma nos dois casos.", "They are on now.": "Agora estão ativados.", "They are off now.": "Agora estão desativados.", "No thanks": "Não, obrigado", "Yes, that’s fine": "Sim, tudo bem", "Close": "Fechar", "Cookie choice": "Escolha de cookies", "Measurement and advertising cookies are off, because your browser asks sites not to track you. There is nothing to choose here.": "Os cookies de medição e publicidade estão desativados porque o seu navegador pede aos sites que não rastreiem você. Não há nada para escolher aqui.",
    'Privacy Policy': 'Política de Privacidade', 'Terms of Service': 'Termos de Serviço', 'Cookie Preferences': 'Preferências de Cookies',
    'All rights reserved.': 'Todos os direitos reservados.',
    'Full day': 'Dia inteiro',
    // Dominican Republic: the home page
    'Discover the': 'Descubra a', 'Dominican Republic': 'República Dominicana',
    'Private airport rides and tours, run with the people who know the country best.': 'Traslados privativos de aeroporto e passeios, com quem melhor conhece o país.',
    'More experiences': 'Mais experiências', 'See all experiences': 'Ver todas as experiências',
    'Watch the tours': 'Assista aos passeios', 'Trending Now': 'Em alta agora', 'Most booked': 'Mais reservado',
    'All experiences': 'Todas as experiências', 'Load more': 'Carregar mais', 'more': 'a mais',
    'The authenticity of local culture.': 'A autenticidade da cultura local.', 'Booked in minutes, run by a local partner.': 'Reservado em minutos, operado por um parceiro local.',
    'The comfort of a private driver.': 'O conforto de um motorista particular.', 'Local drivers and guides': 'Motoristas e guias locais',
    'Flexible cancellation': 'Cancelamento flexível',
    // Ready-made days (the home page rail and the itinerary)
    'Ready-made days': 'Dias prontos', 'Whole days, already planned': 'Dias inteiros, já planejados',
    'Two or three experiences run back to back, in the right order, driven door to door. Book a ready-made day or build your own, you decide.': 'Duas ou três experiências em sequência, na ordem certa, com transporte porta a porta. Reserve um dia pronto ou monte o seu, você decide.',
    'Adding a ready-made day replaces {tour} in your itinerary.': 'Adicionar um dia pronto substitui {tour} no seu roteiro.',
    'Adding a ready-made day replaces the {n} tours in your itinerary.': 'Adicionar um dia pronto substitui os {n} passeios do seu roteiro.',
    'Your itinerary is {day}, a ready-made day.': 'Seu roteiro é {day}, um dia pronto.',
    'Your itinerary holds {n} ready-made days.': 'Seu roteiro tem {n} dias prontos.',
    'Includes the tour in your itinerary, as one day.': 'Inclui o passeio do seu roteiro, em um só dia.',
    'Includes both tours in your itinerary, as one day.': 'Inclui os dois passeios do seu roteiro, em um só dia.',
    'Includes the {n} tours in your itinerary, as one day.': 'Inclui os {n} passeios do seu roteiro, em um só dia.',
    'Replaces {tours} in your itinerary.': 'Substitui {tours} no seu roteiro.', 'and': 'e', 'in one day': 'em um dia',
    'Add this day': 'Adicionar este dia', '✓ Added': '✓ Adicionado', 'Remove': 'Remover',
    'Adding a single tour replaces your ready-made day.': 'Adicionar um passeio avulso substitui seu dia pronto.',
    'Adding a single tour replaces your ready-made days.': 'Adicionar um passeio avulso substitui seus dias prontos.',
    // Food stops (shown once lib/eats has any)
    'Food & Culture': 'Comida e cultura', 'A Taste of the Island': 'Um gostinho da ilha', 'Free stop': 'Parada grátis',
    'Choose a tour': 'Escolha um passeio', 'Day is full': 'Dia lotado', 'Off your route': 'Fora da sua rota', '✓ On your route': '✓ Na sua rota',
    '+ Add to itinerary': '+ Adicionar ao roteiro', 'Food stops': 'Paradas para comer', 'free': 'grátis',
    'Free roadside stops, your driver builds them into your route. They ride along your tours and stay near them, so no stop adds a drive to the day.': 'Paradas grátis pelo caminho, que seu motorista inclui na rota. Ficam no trajeto dos seus passeios e perto deles, então nenhuma parada acrescenta deslocamento ao dia.',
    // Navigation and search
    'Secure checkout': 'Pagamento seguro', 'Resorts · airport transfers': 'Resorts · traslados de aeroporto',
    'Airport transfer from': 'Traslado do aeroporto', 'Tours': 'Passeios', 'Results': 'Resultados', 'Tour': 'Passeio',
    'No destinations found': 'Nenhum destino encontrado', 'Start your search': 'Comece sua busca', 'Transfers': 'Traslados', 'Trip': 'Viagem',
    'Where to?': 'Para onde?', 'Search': 'Buscar', 'Your itinerary': 'Seu roteiro', 'Currency': 'Moeda', 'Profile': 'Perfil', 'Sign in': 'Entrar',
    // Explore
    'The Dominican Republic, beyond the resort': 'A República Dominicana, além do resort',
    'Puerto Plata tours and day trips': 'Passeios e bate-voltas em Puerto Plata',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing or by where you are staying.': 'Todos os passeios que vendemos, privativos para o seu grupo, com busca no seu hotel ou no terminal de cruzeiros incluída no preço. Filtre pelo que você tem vontade de fazer ou por onde vai ficar.',
    'Search experiences...': 'Buscar experiências...', 'Where are you staying?': 'Onde você vai ficar?', 'Staying in': 'Hospedagem em',
    'Clear filters': 'Limpar filtros',
    // Tour pages and cards
    'New': 'Novo', 'Not booked online from': 'Sem reserva on-line saindo de', 'Added': 'Adicionado', 'Get a price': 'Pedir preço',
    'Book this instead': 'Trocar por este', 'In your trip': 'Na sua viagem', 'Not taking bookings right now.': 'Reservas suspensas no momento.',
    'See other tours': 'Ver outros passeios', 'Price by where you stay': 'Preço conforme sua hospedagem', 'Full policy': 'Política completa',
    'All details, ages and what to bring': 'Todos os detalhes, idades e o que levar', 'All details and ages': 'Todos os detalhes e idades', 'All details and what to bring': 'Todos os detalhes e o que levar', 'All details': 'Todos os detalhes',
    'No comments yet. Be the first below.': 'Ainda não há comentários. Deixe o primeiro abaixo.',
    'Reply': 'Responder', 'Replaces your day': 'Substitui seu dia', 'Another day': 'Outro dia',
    // Where the guest is staying (the price line and the area sheet)
    'Change': 'Alterar', 'where you are staying': 'sua hospedagem', 'to': 'a', 'by where you stay': 'conforme sua hospedagem',
    'See your price': 'Ver seu preço', 'choose where you are staying': 'escolha onde você vai ficar',
    'Staying in Puerto Plata': 'Hospedagem em Puerto Plata',
    'Tap your area to add it at that price.': 'Toque na sua região para adicionar o passeio por esse preço.',
    'Nothing is charged until you pay at checkout.': 'Nada é cobrado até você concluir o pagamento.',
    'Staying elsewhere? Email': 'Vai ficar em outro lugar? Escreva para', 'for a price.': 'e peça um preço.', 'Not booked online': 'Sem reserva on-line',
    // Itinerary and checkout
    'Your Itinerary': 'Seu roteiro', 'Subtotal': 'Subtotal', 'Total': 'Total', 'Continue to checkout': 'Ir para o pagamento',
    'Flexible cancellation within 48 hrs of booking': 'Cancelamento flexível até 48 h após a reserva',
    'Your trip': 'Sua viagem', 'guest': 'hóspede', 'guests': 'hóspedes', 'Back': 'Voltar', 'Order Summary': 'Resumo do pedido', 'Payment': 'Pagamento',
    'Trip date': 'Data da viagem', 'Your details': 'Seus dados', 'Payment Details': 'Dados de pagamento', 'Processing...': 'Processando...',
    'Complete Booking': 'Concluir reserva', 'Encrypted & secure': 'Criptografado e seguro', 'full policy': 'política completa',
    // Footer
    'Discover the Dominican Republic beyond the resort. Private airport rides and tours, run with the people who know it best.': 'Descubra a República Dominicana além do resort. Traslados privativos de aeroporto e passeios, com quem melhor a conhece.',
    'Contact us': 'Fale conosco', 'Partner with us': 'Seja parceiro', 'Social media': 'Redes sociais',
    // Tours (lib/catalogue.ts): titles
    'Puerto Plata City Tour with Lunch': 'City tour em Puerto Plata com almoço',
    'Puerto Plata City Tour + Cable Car': 'City tour em Puerto Plata + teleférico',
    'ATV Trail Ride in Puerto Plata': 'Trilha de quadriciclo em Puerto Plata',
    'Damajagua Falls: Climb, Jump & Slide': 'Cachoeiras de Damajagua: suba, pule e escorregue',
    'Countryside Buggy Ride for Two': 'Passeio de buggy pelo interior para dois',
    'Puerto Plata City Tour': 'City tour em Puerto Plata',
    'Puerto Plata City Tour + Zip Line': 'City tour em Puerto Plata + tirolesa',
    'Monkey Park & Plantation': 'Parque dos macacos e plantação',
    'Cable Car to Mount Isabel de Torres': 'Teleférico até o Monte Isabel de Torres',
    'Puerto Plata City Tour + Double ATV': 'City tour em Puerto Plata + quadriciclo duplo',
    'Damajagua Falls, Zip Line & Lunch': 'Cachoeiras de Damajagua, tirolesa e almoço',
    'Damajagua Falls + Double ATV': 'Cachoeiras de Damajagua + quadriciclo duplo',
    'Damajagua Falls + Puerto Plata City Tour': 'Cachoeiras de Damajagua + city tour em Puerto Plata',
    // Tours: the story row's labels (components/ReelStories storyLabel drops a closing " in <Place>" or " from <Place>"), and the durations
    'ATV Trail Ride': 'Trilha de quadriciclo', '2 hrs': '2 horas', '3 hrs': '3 horas', '4 hrs': '4 horas', '5 hrs': '5 horas',
    // Tours: descriptions
    'The fortress, the Amber Museum and the old town, rum, cigar and chocolate stops, then a sit-down Dominican lunch with time to enjoy it.': 'A fortaleza, o Museu do Âmbar e o centro histórico, paradas para rum, charutos e chocolate e depois um almoço dominicano servido à mesa, com tempo para aproveitar.',
    "The old town's fortress, amber and cathedral, then the cable car up Mount Isabel de Torres to the Christ statue and the whole bay below.": 'A fortaleza, o âmbar e a catedral do centro histórico e depois o teleférico até o alto do Monte Isabel de Torres, com a estátua do Cristo e toda a baía lá embaixo.',
    'A quad of your own on the dirt tracks, mud and river crossings in the countryside behind Puerto Plata, with a guide.': 'O seu próprio quadriciclo por estradas de terra, lama e travessias de rio no interior de Puerto Plata, com um guia.',
    'Climb the limestone canyon at Damajagua with a park guide, then come back down the falls by jumping into the pools and sliding the rock.': 'Suba o cânion de calcário de Damajagua com um guia do parque e depois desça pelas cachoeiras pulando nas piscinas naturais e escorregando pelas pedras.',
    'At the wheel of a two-seat buggy on the dirt roads and muddy tracks outside Puerto Plata, with a stop in the countryside on the way.': 'Ao volante de um buggy de dois lugares por estradas de terra e trilhas enlameadas nos arredores de Puerto Plata, com uma parada no interior pelo caminho.',
    'Rum, cigars and chocolate where they are made, the Amber Museum and the old town, then the pink street and Umbrella Street for photos.': 'Rum, charutos e chocolate onde são feitos, o Museu do Âmbar e o centro histórico e depois a rua cor-de-rosa e a Rua dos Guarda-Chuvas para as fotos.',
    "The old town's landmarks with your own guide, then a zip line circuit over the green hills outside the city.": 'Os pontos turísticos do centro histórico com seu próprio guia e depois um circuito de tirolesas sobre as colinas verdes nos arredores da cidade.',
    'Feed the monkeys and photograph them up close as they climb onto your hands, then walk the plantation and meet the other animals.': 'Dê comida aos macacos e fotografe-os de perto enquanto sobem nas suas mãos, depois percorra a plantação e conheça os outros animais.',
    'Ride the cable car nearly 800 metres up Mount Isabel de Torres to the Christ statue, the botanical gardens and the view over Puerto Plata bay.': 'Suba de teleférico quase 800 metros pelo Monte Isabel de Torres até a estátua do Cristo, o jardim botânico e a vista da baía de Puerto Plata.',
    'See the old town with your own guide, then ride the muddy trails outside the city two to a quad.': 'Conheça o centro histórico com seu próprio guia e depois percorra as trilhas enlameadas fora da cidade, duas pessoas por quadriciclo.',
    'Climb and slide the Damajagua waterfalls, fly a zip line circuit, then sit down to a Dominican meal, all in one half day.': 'Suba e escorregue pelas cachoeiras de Damajagua, voe num circuito de tirolesas e depois sente-se para uma refeição dominicana, tudo em meio dia.',
    'The waterfalls of Damajagua first, then two of you share a quad on the trails outside Puerto Plata, in one five-hour outing.': 'Primeiro as cachoeiras de Damajagua e depois um quadriciclo para dois pelas trilhas nos arredores de Puerto Plata, num único passeio de cinco horas.',
    "Jump and slide the Damajagua waterfalls, then dry off on a drive through Puerto Plata's old town and its landmarks.": 'Pule e escorregue nas cachoeiras de Damajagua e depois seque-se num passeio de carro pelo centro histórico de Puerto Plata e seus pontos turísticos.',
  },
  ja: {
    // The words the Dec 17 2026 walk found still in English on the translated pages: the home page's two buttons and price
    // line, the tour reel's facts, units and Next bar, the explore page's sentence, and the header's search and Who.
    'Book Your Airport Transfer': '空港送迎を予約',
    'Explore Experiences': '体験を探す',
    'From {price}': '{price}から',
    'What\'s included': '含まれるもの',
    'What\'s included and ages': '含まれるもの・年齢',
    'What\'s included and what to bring': '含まれるもの・持ち物',
    'What\'s included, ages and what to bring': '含まれるもの・年齢・持ち物',
    'per person': 'お一人様',
    'up to {n} people': '{n}名まで',
    'Clips': 'クリップ',
    'Next: {title}': '次：{title}',
    'Hotel or cruise terminal pickup': 'ホテルまたはクルーズターミナルでお迎え',
    'Private air-conditioned vehicle': 'エアコン付き専用車',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing.': '販売中のすべてのツアーです。グループ専用で、ホテルまたはクルーズターミナルでのお迎えは料金に含まれます。やりたいことで絞り込めます。',
    'Language and currency': '言語と通貨',
    'Every hotel and its fare': '全ホテルの料金',
    'Private rides from four airports': '4つの空港からの専用送迎',
    'We price your trip for this many.': 'この人数で料金を計算します。',
    'Featured': 'おすすめ',
    'Ages and fitness': '年齢と体力',
    'Pickup': 'お迎え',
    'Price': '料金',
    'Cancellation': 'キャンセル',
    'Send': '送る',
    'Fewer guests': '人数を減らす',
    'More guests': '人数を増やす',
    'Hotel pickup in {area}': '{area}のホテルへ送迎', 'Staying elsewhere?': 'ほかの場所に滞在中ですか？',
    'Private, not pooled': '完全プライベート、相乗りなし', 'A person on email': 'メールには人が返信', 'One price per vehicle': '車両ごとの一律料金', 'One fare for up to 4': '4名まで同一料金', 'Paid to the people who drive it': '運転する人に支払われます',
    'Discover': '発見する', 'beyond the resort.': 'リゾートを超えて。',
    'What is included': '含まれるもの', 'Not included': '含まれないもの',
    'What to bring': '持ち物', 'Good to know': '知っておきたいこと',
    'Popular destinations': '人気の目的地', 'Featured experiences': '注目の体験',
    'Pause destinations': '目的地のスライドを一時停止', 'Play destinations': '目的地のスライドを再生', 'Previous destination': '前の目的地', 'Next destination': '次の目的地', '{n} tours': '{n}件のツアー', '1 tour': '1件のツアー',
    'Add to Trip': '旅行に追加', 'Saved': '保存済み', 'Explore': '探索', 'Checkout': '精算',
    '/person': '/人', 'From': 'から', 'Itinerary': '旅程',
    'When': 'いつ', 'Where': 'どこ', 'Who': '誰', 'Guests': 'ゲスト',
    'Comments': 'コメント', 'Contact Us': 'お問い合わせ',
    // Categories
    'Adventure': 'アドベンチャー', 'Nature': '自然', 'Music': '音楽', 'Food': 'グルメ', 'Culture': '文化', 'Water': 'マリン',
    // Footer
    'Recommended on': '推薦', 'Excellent': '優秀',
    'Airport transfers': '空港送迎', 'All airport transfers': 'すべての空港送迎', 'Book with your AI assistant': 'AIアシスタントで予約', 'Company': '会社', 'Resources': 'リソース', 'Destinations': '目的地', 'Connect': 'つながる', 'Find us on': '掲載先',
    'About': '会社概要', 'Careers': '採用情報', 'Press': 'プレス', 'Blog': 'ブログ',
    'Help Center': 'ヘルプセンター', 'Safety': '安全性', 'Accessibility': 'アクセシビリティ', 'Gift Cards': 'ギフトカード',
    'Privacy Policy': 'プライバシーポリシー', 'Terms of Service': '利用規約', 'Cookie Preferences': 'Cookie設定',
    'All rights reserved.': '全著作権所有。',
    'Full day': '終日',
    // Dominican Republic: the home page
    'Discover the': 'まだ見ぬ', 'Dominican Republic': 'ドミニカ共和国',
    'Private airport rides and tours, run with the people who know the country best.': 'ツアーとプライベートな空港送迎を、この国を誰よりもよく知る人たちと一緒に。',
    'More experiences': 'その他の体験', 'See all experiences': 'すべての体験を見る',
    'Watch the tours': 'ツアーの動画を見る', 'Trending Now': '今話題', 'Most booked': '予約数トップ', 'All experiences': 'すべての体験', 'Load more': 'さらに表示', 'more': '件',
    'The authenticity of local culture.': '地元文化の、ありのままの魅力。', 'Booked in minutes, run by a local partner.': '数分で予約、運営は地元のパートナー。', 'The comfort of a private driver.': 'プライベートドライバーの快適さ。',
    'Local drivers and guides': '地元のドライバーとガイド', 'Flexible cancellation': '柔軟なキャンセル',
    // Ready-made days (the home page rail and the itinerary)
    'Ready-made days': '1日パッケージ', 'Whole days, already planned': 'まるごと1日、計画済み',
    'Two or three experiences run back to back, in the right order, driven door to door. Book a ready-made day or build your own, you decide.': '2〜3つの体験を正しい順番で続けて楽しめます。移動はドアからドアまで。1日パッケージを予約するか、自分で組み立てるかはお好みで。',
    'Adding a ready-made day replaces {tour} in your itinerary.': '1日パッケージを追加すると、旅程の{tour}と入れ替わります。',
    'Adding a ready-made day replaces the {n} tours in your itinerary.': '1日パッケージを追加すると、旅程の{n}件のツアーと入れ替わります。',
    'Your itinerary is {day}, a ready-made day.': '旅程は1日パッケージ「{day}」です。', 'Your itinerary holds {n} ready-made days.': '旅程には1日パッケージが{n}件あります。',
    'Includes the tour in your itinerary, as one day.': '旅程のツアーを含む、1日のプランです。',
    'Includes both tours in your itinerary, as one day.': '旅程の2つのツアーを含む、1日のプランです。',
    'Includes the {n} tours in your itinerary, as one day.': '旅程の{n}件のツアーを含む、1日のプランです。', 'Replaces {tours} in your itinerary.': '旅程の{tours}と入れ替わります。',
    'and': 'と', 'in one day': '件の体験を1日で', 'Add this day': 'この日程を追加', '✓ Added': '✓ 追加済み', 'Remove': '削除',
    'Adding a single tour replaces your ready-made day.': 'ツアーを単体で追加すると、1日パッケージと入れ替わります。',
    'Adding a single tour replaces your ready-made days.': 'ツアーを単体で追加すると、お選びの1日パッケージと入れ替わります。',
    // Food stops (shown once lib/eats has any)
    'Food & Culture': '食と文化', 'A Taste of the Island': '島の味', 'Free stop': '無料の立ち寄り', 'Choose a tour': 'ツアーを選ぶ', 'Day is full': '1日の予定がいっぱい',
    'Off your route': 'ルート外', '✓ On your route': '✓ ルートに追加済み', '+ Add to itinerary': '+ 旅程に追加', 'Food stops': '食事の立ち寄り先', 'free': '無料',
    'Free roadside stops, your driver builds them into your route. They ride along your tours and stay near them, so no stop adds a drive to the day.': '道沿いの無料の立ち寄り先で、ドライバーがルートに組み込みます。ツアーの道中や近くにあるので、立ち寄りで移動が増えることはありません。',
    // Navigation and search
    'Secure checkout': '安全なお支払い', 'Resorts · airport transfers': 'リゾート · 空港送迎', 'Airport transfer from': '空港送迎：', 'Tours': 'ツアー', 'Results': '検索結果',
    'Tour': 'ツアー', 'No destinations found': '目的地が見つかりません', 'Start your search': '検索をはじめる', 'Transfers': '空港送迎', 'Trip': '旅程', 'Where to?': 'どこへ行きますか？',
    'Search': '検索', 'Your itinerary': 'あなたの旅程', 'Currency': '通貨', 'Profile': 'プロフィール', 'Sign in': 'ログイン',
    // Explore
    'The Dominican Republic, beyond the resort': 'リゾートの外のドミニカ共和国', 'Puerto Plata tours and day trips': 'Puerto Plataのツアーと日帰り旅行',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing or by where you are staying.': '販売中のすべてのツアーです。グループ専用で、ホテルまたはクルーズターミナルでのお迎えは料金に含まれます。やりたいことや滞在先で絞り込めます。',
    'Search experiences...': '体験を検索...', 'Where are you staying?': 'ご滞在先はどちらですか？', 'Staying in': '滞在先：', 'Clear filters': '絞り込みを解除',
    // Tour pages and cards
    'New': '新着', 'Not booked online from': 'オンライン予約対象外の地域：', 'Added': '追加済み', 'Get a price': '料金を問い合わせる', 'Book this instead': 'こちらに変更',
    'In your trip': '旅程に追加済み', 'Not taking bookings right now.': '現在、予約の受付を停止しています。', 'See other tours': 'ほかのツアーを見る',
    'Price by where you stay': '滞在先ごとの料金', 'Full policy': '規定の全文', 'All details, ages and what to bring': '詳細・年齢・持ち物をすべて見る', 'All details and ages': '詳細・年齢をすべて見る', 'All details and what to bring': '詳細・持ち物をすべて見る', 'All details': '詳細をすべて見る',
    'No comments yet. Be the first below.': 'まだコメントはありません。下から最初のひとことをどうぞ。', 'Reply': '返信', 'Replaces your day': 'この日の予定と入れ替え', 'Another day': '別の日に',
    // Where the guest is staying (the price line and the area sheet)
    'Change': '変更', 'where you are staying': '滞在先', 'to': '〜', 'by where you stay': '（滞在先により異なります）', 'See your price': '料金を確認',
    'choose where you are staying': '滞在先を選んでください', 'Staying in Puerto Plata': '滞在先：Puerto Plata',
    'Tap your area to add it at that price.': 'エリアをタップすると、その料金で追加されます。', 'Nothing is charged until you pay at checkout.': 'お支払い手続きで支払うまで、料金は発生しません。',
    'Staying elsewhere? Email': 'ほかの場所にご滞在ですか？', 'for a price.': 'まで料金をお問い合わせください。', 'Not booked online': 'オンライン予約不可', 'Close': '閉じる',
    // Itinerary and checkout
    'Your Itinerary': 'あなたの旅程', 'Subtotal': '小計', 'Total': '合計', 'Continue to checkout': 'お支払いへ進む',
    'Flexible cancellation within 48 hrs of booking': '予約後48時間以内は柔軟にキャンセル可能', 'Your trip': 'ご旅行内容', 'guest': '名', 'guests': '名', 'Back': '戻る',
    'Order Summary': 'ご注文内容', 'Payment': 'お支払い', 'Trip date': '旅行日', 'Your details': 'お客様情報', 'Payment Details': 'お支払い情報', 'Processing...': '処理中...',
    'Complete Booking': '予約を確定する', 'Encrypted & secure': '暗号化で安全', 'full policy': '規定の全文',
    // Footer
    'Discover the Dominican Republic beyond the resort. Private airport rides and tours, run with the people who know it best.': 'リゾートの外のドミニカ共和国を発見しよう。ツアーとプライベートな空港送迎を、この国を誰よりもよく知る人たちと一緒に。',
    'Contact us': 'お問い合わせ', 'Partner with us': '提携について', 'Social media': 'ソーシャルメディア',
    // Tours (lib/catalogue.ts): titles
    'Puerto Plata City Tour with Lunch': 'ランチ付きPuerto Plata市内観光',
    'Puerto Plata City Tour + Cable Car': 'Puerto Plata市内観光＋ロープウェイ',
    'ATV Trail Ride in Puerto Plata': 'Puerto PlataでATVトレイルライド',
    'Damajagua Falls: Climb, Jump & Slide': 'Damajaguaの滝：クライミング、ジャンプ＆スライド',
    'Countryside Buggy Ride for Two': '2人乗りバギーで田園ドライブ',
    'Puerto Plata City Tour': 'Puerto Plata市内観光',
    'Puerto Plata City Tour + Zip Line': 'Puerto Plata市内観光＋ジップライン',
    'Monkey Park & Plantation': 'モンキーパーク＆農園',
    'Cable Car to Mount Isabel de Torres': 'ロープウェイでIsabel de Torres山へ',
    'Puerto Plata City Tour + Double ATV': 'Puerto Plata市内観光＋2人乗りATV',
    'Damajagua Falls, Zip Line & Lunch': 'Damajaguaの滝、ジップライン＆ランチ',
    'Damajagua Falls + Double ATV': 'Damajaguaの滝＋2人乗りATV',
    'Damajagua Falls + Puerto Plata City Tour': 'Damajaguaの滝＋Puerto Plata市内観光',
    // Tours: the story row's labels (components/ReelStories storyLabel drops a closing " in <Place>" or " from <Place>"), and the durations
    'ATV Trail Ride': 'ATVトレイルライド', '2 hrs': '2時間', '3 hrs': '3時間', '4 hrs': '4時間', '5 hrs': '5時間',
    // Tours: descriptions
    'The fortress, the Amber Museum and the old town, rum, cigar and chocolate stops, then a sit-down Dominican lunch with time to enjoy it.': '要塞、琥珀博物館、旧市街を巡り、ラム酒、葉巻、チョコレートのお店に立ち寄ったら、席についてドミニカ料理の昼食をゆっくり味わいます。',
    "The old town's fortress, amber and cathedral, then the cable car up Mount Isabel de Torres to the Christ statue and the whole bay below.": '旧市街の要塞、琥珀、大聖堂を巡ったら、ロープウェイでIsabel de Torres山を上ってキリスト像へ。眼下には湾全体が広がります。',
    'A quad of your own on the dirt tracks, mud and river crossings in the countryside behind Puerto Plata, with a guide.': '自分専用のATVに乗り、Puerto Plataの背後に広がる田園地帯で、未舗装の道やぬかるみ、川渡りをガイドと一緒に走ります。',
    'Climb the limestone canyon at Damajagua with a park guide, then come back down the falls by jumping into the pools and sliding the rock.': '公園のガイドと一緒にDamajaguaの石灰岩の渓谷を登ったら、帰りは滝つぼに飛び込み、岩を滑り降りながら下ります。',
    'At the wheel of a two-seat buggy on the dirt roads and muddy tracks outside Puerto Plata, with a stop in the countryside on the way.': '2人乗りバギーのハンドルを握り、Puerto Plata郊外の未舗装路やぬかるんだ道を走ります。途中、田園地帯で休憩も。',
    'Rum, cigars and chocolate where they are made, the Amber Museum and the old town, then the pink street and Umbrella Street for photos.': 'ラム酒、葉巻、チョコレートが作られる現場を訪ね、琥珀博物館と旧市街を巡ったら、最後はピンクの通りと傘の通りで写真撮影を。',
    "The old town's landmarks with your own guide, then a zip line circuit over the green hills outside the city.": '専属ガイドと旧市街の名所を巡ったら、街の外に広がる緑の丘の上をジップラインで飛びます。',
    'Feed the monkeys and photograph them up close as they climb onto your hands, then walk the plantation and meet the other animals.': 'サルにエサをあげ、手に乗ってくる姿を間近で撮影。そのあとは農園を歩いて、ほかの動物たちにも会いに行きます。',
    'Ride the cable car nearly 800 metres up Mount Isabel de Torres to the Christ statue, the botanical gardens and the view over Puerto Plata bay.': 'ロープウェイでIsabel de Torres山を800m近く上り、キリスト像と植物園へ。Puerto Plata湾の眺めも楽しめます。',
    'See the old town with your own guide, then ride the muddy trails outside the city two to a quad.': '専属ガイドと旧市街を巡ったら、2人で1台のATVに乗って、街の外のぬかるんだトレイルを走ります。',
    'Climb and slide the Damajagua waterfalls, fly a zip line circuit, then sit down to a Dominican meal, all in one half day.': 'Damajaguaの滝を登って滑り降り、ジップラインのコースを飛んだら、席についてドミニカ料理を味わいます。すべて半日で楽しめます。',
    'The waterfalls of Damajagua first, then two of you share a quad on the trails outside Puerto Plata, in one five-hour outing.': 'まずはDamajaguaの滝へ。そのあと2人で1台のATVに乗り、Puerto Plata郊外のトレイルを走ります。合わせて5時間のツアーです。',
    "Jump and slide the Damajagua waterfalls, then dry off on a drive through Puerto Plata's old town and its landmarks.": 'Damajaguaの滝で飛び込んで滑ったら、Puerto Plataの旧市街と名所をめぐるドライブで体を乾かします。',
  },
  zh: {
    // The words the Dec 17 2026 walk found still in English on the translated pages: the home page's two buttons and price
    // line, the tour reel's facts, units and Next bar, the explore page's sentence, and the header's search and Who.
    'Book Your Airport Transfer': '预订机场接送',
    'Explore Experiences': '探索体验',
    'From {price}': '{price}起',
    'What\'s included': '包含内容',
    'What\'s included and ages': '包含内容和年龄要求',
    'What\'s included and what to bring': '包含内容和携带物品',
    'What\'s included, ages and what to bring': '包含内容、年龄要求和携带物品',
    'per person': '每人',
    'up to {n} people': '最多{n}人',
    'Clips': '短片',
    'Next: {title}': '下一个：{title}',
    'Hotel or cruise terminal pickup': '酒店或邮轮码头接人',
    'Private air-conditioned vehicle': '带空调的专车',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing.': '我们销售的所有游览项目，均为您的团体专享，价格含酒店或邮轮码头接人服务。可按想玩的内容筛选。',
    'Language and currency': '语言和货币',
    'Every hotel and its fare': '所有酒店及价格',
    'Private rides from four airports': '四个机场的专车接送',
    'We price your trip for this many.': '我们按此人数计算行程价格。',
    'Featured': '精选',
    'Ages and fitness': '年龄与体能',
    'Pickup': '接送',
    'Price': '价格',
    'Cancellation': '取消',
    'Send': '发送',
    'Fewer guests': '减少人数',
    'More guests': '增加人数',
    'Hotel pickup in {area}': '{area}酒店接送', 'Staying elsewhere?': '住在其他地方？',
    'Private, not pooled': '私人包车，不拼车', 'A person on email': '邮件由真人回复', 'One price per vehicle': '按车计价', 'One fare for up to 4': '最多4人同一价格', 'Paid to the people who drive it': '付给为你开车的人',
    'Discover': '发现', 'beyond the resort.': '超越度假村。',
    'What is included': '包含内容', 'Not included': '不包含',
    'What to bring': '携带物品', 'Good to know': '温馨提示',
    'Popular destinations': '热门目的地', 'Featured experiences': '精选体验',
    'Pause destinations': '暂停目的地轮播', 'Play destinations': '播放目的地轮播', 'Previous destination': '上一个目的地', 'Next destination': '下一个目的地', '{n} tours': '{n}个游览项目', '1 tour': '1个游览项目',
    'Add to Trip': '添加到行程', 'Saved': '已保存', 'Explore': '探索', 'Checkout': '结账',
    '/person': '/人', 'From': '起', 'Itinerary': '行程',
    'When': '何时', 'Where': '哪里', 'Who': '谁', 'Guests': '客人',
    'Comments': '评论', 'Contact Us': '联系我们',
    // Categories
    'Adventure': '冒险', 'Nature': '自然', 'Music': '音乐', 'Food': '美食', 'Culture': '文化', 'Water': '水上',
    // Footer
    'Recommended on': '推荐于', 'Excellent': '优秀',
    'Airport transfers': '机场接送', 'All airport transfers': '全部机场接送', 'Book with your AI assistant': '用 AI 助手预订', 'Company': '公司', 'Resources': '资源', 'Destinations': '目的地', 'Connect': '联系', 'Find us on': '在此找到我们',
    'About': '关于', 'Careers': '招聘', 'Press': '新闻', 'Blog': '博客',
    'Help Center': '帮助中心', 'Safety': '安全', 'Accessibility': '无障碍', 'Gift Cards': '礼品卡',
    'Privacy Policy': '隐私政策', 'Terms of Service': '服务条款', 'Cookie Preferences': 'Cookie偏好',
    'All rights reserved.': '版权所有。',
    'Full day': '全天',
    // Dominican Republic: the home page
    'Discover the': '探索', 'Dominican Republic': '多米尼加共和国',
    'Private airport rides and tours, run with the people who know the country best.': '游览项目和私人机场接送，与最了解这个国家的人一起打造。',
    'More experiences': '更多体验', 'See all experiences': '查看全部体验',
    'Watch the tours': '观看游览视频', 'Trending Now': '时下热门', 'Most booked': '预订最多', 'All experiences': '全部体验', 'Load more': '加载更多', 'more': '项',
    'The authenticity of local culture.': '原汁原味的本土文化。', 'Booked in minutes, run by a local partner.': '几分钟即可预订，由当地合作伙伴运营。', 'The comfort of a private driver.': '私人司机的舒适体验。', 'Local drivers and guides': '本地司机与导游',
    'Flexible cancellation': '灵活取消',
    // Ready-made days (the home page rail and the itinerary)
    'Ready-made days': '一日套餐', 'Whole days, already planned': '整整一天，已为您安排好',
    'Two or three experiences run back to back, in the right order, driven door to door. Book a ready-made day or build your own, you decide.': '两到三个体验依次衔接，顺序合理，全程门到门接送。预订一日套餐，或自己搭配，由您决定。',
    'Adding a ready-made day replaces {tour} in your itinerary.': '添加一日套餐将替换您行程中的{tour}。',
    'Adding a ready-made day replaces the {n} tours in your itinerary.': '添加一日套餐将替换您行程中的{n}个游览项目。',
    'Your itinerary is {day}, a ready-made day.': '您的行程是一日套餐“{day}”。', 'Your itinerary holds {n} ready-made days.': '您的行程中有{n}个一日套餐。',
    'Includes the tour in your itinerary, as one day.': '包含您行程中的游览项目，合为一天。', 'Includes both tours in your itinerary, as one day.': '包含您行程中的两个游览项目，合为一天。',
    'Includes the {n} tours in your itinerary, as one day.': '包含您行程中的{n}个游览项目，合为一天。', 'Replaces {tours} in your itinerary.': '将替换您行程中的{tours}。',
    'and': '和', 'in one day': '个体验，一天玩遍', 'Add this day': '添加这一天', '✓ Added': '✓ 已添加', 'Remove': '移除',
    'Adding a single tour replaces your ready-made day.': '添加单个游览项目将替换您的一日套餐。',
    'Adding a single tour replaces your ready-made days.': '添加单个游览项目将替换您的所有一日套餐。',
    // Food stops (shown once lib/eats has any)
    'Food & Culture': '美食与文化', 'A Taste of the Island': '岛上风味', 'Free stop': '免费停靠', 'Choose a tour': '选择游览项目', 'Day is full': '当天已满',
    'Off your route': '不在您的路线上', '✓ On your route': '✓ 已加入路线', '+ Add to itinerary': '+ 加入行程', 'Food stops': '美食停靠点', 'free': '免费',
    'Free roadside stops, your driver builds them into your route. They ride along your tours and stay near them, so no stop adds a drive to the day.': '沿途免费停靠，司机会把它们安排进您的路线。它们就在游览途中和附近，因此不会给当天增加车程。',
    // Navigation and search
    'Secure checkout': '安全结账', 'Resorts · airport transfers': '度假村 · 机场接送', 'Airport transfer from': '机场接送：', 'Tours': '游览项目', 'Results': '搜索结果',
    'Tour': '游览', 'No destinations found': '未找到目的地', 'Start your search': '开始搜索', 'Transfers': '机场接送', 'Trip': '行程', 'Where to?': '想去哪里？', 'Search': '搜索',
    'Your itinerary': '您的行程', 'Currency': '货币', 'Profile': '个人资料', 'Sign in': '登录',
    // Explore
    'The Dominican Republic, beyond the resort': '度假村之外的多米尼加共和国', 'Puerto Plata tours and day trips': 'Puerto Plata 游览与一日游',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing or by where you are staying.': '我们销售的所有游览项目，均为您的团体专享，价格含酒店或邮轮码头接人服务。可按想玩的内容或住宿地点筛选。',
    'Search experiences...': '搜索体验...', 'Where are you staying?': '您住在哪里？', 'Staying in': '住在', 'Clear filters': '清除筛选',
    // Tour pages and cards
    'New': '新上线', 'Not booked online from': '该地区不可在线预订：', 'Added': '已添加', 'Get a price': '询价', 'Book this instead': '改订这个', 'In your trip': '已在行程中',
    'Not taking bookings right now.': '目前暂停接受预订。', 'See other tours': '查看其他游览项目', 'Price by where you stay': '按住宿地点计价', 'Full policy': '完整政策',
    'All details, ages and what to bring': '全部详情、年龄要求和携带物品', 'All details and ages': '全部详情和年龄要求', 'All details and what to bring': '全部详情和携带物品', 'All details': '全部详情', 'No comments yet. Be the first below.': '还没有评论，在下方写下第一条吧。', 'Reply': '回复',
    'Replaces your day': '将替换当天行程', 'Another day': '换一天',
    // Where the guest is staying (the price line and the area sheet)
    'Change': '更改', 'where you are staying': '住宿地点', 'to': '至', 'by where you stay': '（视住宿地点而定）', 'See your price': '查看您的价格',
    'choose where you are staying': '请选择住宿地点', 'Staying in Puerto Plata': '住在 Puerto Plata',
    'Tap your area to add it at that price.': '点按您所在的区域，即按该价格添加。', 'Nothing is charged until you pay at checkout.': '在结账付款前不会收取任何费用。',
    'Staying elsewhere? Email': '住在其他地方？请发邮件至', 'for a price.': '询价。', 'Not booked online': '不可在线预订', 'Close': '关闭',
    // Itinerary and checkout
    'Your Itinerary': '您的行程', 'Subtotal': '小计', 'Total': '总计', 'Continue to checkout': '去结账',
    'Flexible cancellation within 48 hrs of booking': '预订后48小时内可灵活取消', 'Your trip': '您的行程', 'guest': '位客人', 'guests': '位客人', 'Back': '返回',
    'Order Summary': '订单摘要', 'Payment': '付款', 'Trip date': '出行日期', 'Your details': '您的信息', 'Payment Details': '付款信息', 'Processing...': '处理中...',
    'Complete Booking': '完成预订', 'Encrypted & secure': '加密且安全', 'full policy': '完整政策',
    // Footer
    'Discover the Dominican Republic beyond the resort. Private airport rides and tours, run with the people who know it best.': '探索度假村之外的多米尼加共和国。游览项目和私人机场接送，与最了解这里的人一起打造。',
    'Contact us': '联系我们', 'Partner with us': '与我们合作', 'Social media': '社交媒体',
    // Tours (lib/catalogue.ts): titles
    'Puerto Plata City Tour with Lunch': 'Puerto Plata 城市观光（含午餐）',
    'Puerto Plata City Tour + Cable Car': 'Puerto Plata 城市观光 + 缆车',
    'ATV Trail Ride in Puerto Plata': 'Puerto Plata 全地形车越野骑行',
    'Damajagua Falls: Climb, Jump & Slide': 'Damajagua 瀑布：攀爬、跳水与滑行',
    'Countryside Buggy Ride for Two': '双人乡村越野车之旅',
    'Puerto Plata City Tour': 'Puerto Plata 城市观光',
    'Puerto Plata City Tour + Zip Line': 'Puerto Plata 城市观光 + 高空滑索',
    'Monkey Park & Plantation': '猴子公园与种植园',
    'Cable Car to Mount Isabel de Torres': '乘缆车登 Isabel de Torres 山',
    'Puerto Plata City Tour + Double ATV': 'Puerto Plata 城市观光 + 双人全地形车',
    'Damajagua Falls, Zip Line & Lunch': 'Damajagua 瀑布、高空滑索与午餐',
    'Damajagua Falls + Double ATV': 'Damajagua 瀑布 + 双人全地形车',
    'Damajagua Falls + Puerto Plata City Tour': 'Damajagua 瀑布 + Puerto Plata 城市观光',
    // Tours: the story row's labels (components/ReelStories storyLabel drops a closing " in <Place>" or " from <Place>"), and the durations
    'ATV Trail Ride': '全地形车越野骑行', '2 hrs': '2小时', '3 hrs': '3小时', '4 hrs': '4小时', '5 hrs': '5小时',
    // Tours: descriptions
    'The fortress, the Amber Museum and the old town, rum, cigar and chocolate stops, then a sit-down Dominican lunch with time to enjoy it.': '游览要塞、琥珀博物馆和老城，在朗姆酒、雪茄和巧克力店铺停留，然后坐下来从容享用一顿多米尼加午餐。',
    "The old town's fortress, amber and cathedral, then the cable car up Mount Isabel de Torres to the Christ statue and the whole bay below.": '游览老城的要塞、琥珀和大教堂，然后乘缆车登上 Isabel de Torres 山，来到基督像前，整个海湾尽收眼底。',
    'A quad of your own on the dirt tracks, mud and river crossings in the countryside behind Puerto Plata, with a guide.': '独自驾驶一辆全地形车，在 Puerto Plata 背后的乡间穿越土路、泥泞和河流，全程有向导带领。',
    'Climb the limestone canyon at Damajagua with a park guide, then come back down the falls by jumping into the pools and sliding the rock.': '在公园向导的带领下攀上 Damajagua 的石灰岩峡谷，然后顺着瀑布返回，跳入水潭，沿岩石滑下。',
    'At the wheel of a two-seat buggy on the dirt roads and muddy tracks outside Puerto Plata, with a stop in the countryside on the way.': '驾驶一辆双座越野车，在 Puerto Plata 郊外的土路和泥泞小道上驰骋，途中还会在乡间停留一站。',
    'Rum, cigars and chocolate where they are made, the Amber Museum and the old town, then the pink street and Umbrella Street for photos.': '到朗姆酒、雪茄和巧克力的产地一探究竟，参观琥珀博物馆和老城，最后去粉红街和雨伞街拍照。',
    "The old town's landmarks with your own guide, then a zip line circuit over the green hills outside the city.": '由专属向导带您游览老城地标，然后到城外青翠的山丘上体验一组高空滑索。',
    'Feed the monkeys and photograph them up close as they climb onto your hands, then walk the plantation and meet the other animals.': '亲手喂猴子，趁它们爬上您的手时近距离拍照，然后漫步种植园，认识园里的其他动物。',
    'Ride the cable car nearly 800 metres up Mount Isabel de Torres to the Christ statue, the botanical gardens and the view over Puerto Plata bay.': '乘缆车沿 Isabel de Torres 山攀升近800米，前往基督像和植物园，俯瞰 Puerto Plata 湾的美景。',
    'See the old town with your own guide, then ride the muddy trails outside the city two to a quad.': '由专属向导带您游览老城，然后两人共乘一辆全地形车，驰骋在城外泥泞的小道上。',
    'Climb and slide the Damajagua waterfalls, fly a zip line circuit, then sit down to a Dominican meal, all in one half day.': '攀爬并滑下 Damajagua 瀑布，体验一组高空滑索，再坐下来享用一顿多米尼加餐，半天全部玩遍。',
    'The waterfalls of Damajagua first, then two of you share a quad on the trails outside Puerto Plata, in one five-hour outing.': '先游 Damajagua 瀑布，再两人共乘一辆全地形车，驰骋在 Puerto Plata 郊外的小道上，全程五小时。',
    "Jump and slide the Damajagua waterfalls, then dry off on a drive through Puerto Plata's old town and its landmarks.": '在 Damajagua 瀑布跳水、滑行，然后乘车游览 Puerto Plata 老城及其地标，一路把身上吹干。',
  },
  ko: {
    // The words the Dec 17 2026 walk found still in English on the translated pages: the home page's two buttons and price
    // line, the tour reel's facts, units and Next bar, the explore page's sentence, and the header's search and Who.
    'Book Your Airport Transfer': '공항 이동 예약',
    'Explore Experiences': '체험 둘러보기',
    'From {price}': '{price}부터',
    'What\'s included': '포함 사항',
    'What\'s included and ages': '포함 사항, 연령',
    'What\'s included and what to bring': '포함 사항, 준비물',
    'What\'s included, ages and what to bring': '포함 사항, 연령, 준비물',
    'per person': '1인당',
    'up to {n} people': '최대 {n}명',
    'Clips': '클립',
    'Next: {title}': '다음: {title}',
    'Hotel or cruise terminal pickup': '호텔 또는 크루즈 터미널 픽업',
    'Private air-conditioned vehicle': '에어컨이 있는 전용 차량',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing.': '저희가 판매하는 모든 투어입니다. 일행만을 위한 프라이빗 투어이며, 호텔 또는 크루즈 터미널 픽업이 요금에 포함되어 있습니다. 하고 싶은 활동으로 골라 보세요.',
    'Language and currency': '언어 및 통화',
    'Every hotel and its fare': '모든 호텔과 요금',
    'Private rides from four airports': '네 개 공항 전용 이동',
    'We price your trip for this many.': '이 인원수로 요금을 계산합니다.',
    'Featured': '추천',
    'Ages and fitness': '연령 및 체력',
    'Pickup': '픽업',
    'Price': '요금',
    'Cancellation': '취소',
    'Send': '보내기',
    'Fewer guests': '인원 줄이기',
    'More guests': '인원 늘리기',
    'Hotel pickup in {area}': '{area} 호텔 픽업', 'Staying elsewhere?': '다른 곳에 머무시나요?',
    'Private, not pooled': '프라이빗, 합승 없음', 'A person on email': '이메일은 사람이 답합니다', 'One price per vehicle': '차량당 하나의 가격', 'One fare for up to 4': '최대 4인 동일 요금', 'Paid to the people who drive it': '운전하는 사람에게 지급',
    'Discover': '발견하다', 'beyond the resort.': '리조트를 넘어서.',
    'What is included': '포함 사항', 'Not included': '불포함 사항',
    'What to bring': '준비물', 'Good to know': '알아두면 좋아요',
    'Popular destinations': '인기 여행지', 'Featured experiences': '추천 체험',
    'Pause destinations': '여행지 슬라이드 일시정지', 'Play destinations': '여행지 슬라이드 재생', 'Previous destination': '이전 여행지', 'Next destination': '다음 여행지', '{n} tours': '투어 {n}개', '1 tour': '투어 1개',
    'Add to Trip': '여행에 추가', 'Saved': '저장됨', 'Explore': '탐색', 'Checkout': '결제',
    '/person': '/인', 'From': '부터', 'Itinerary': '일정',
    'When': '언제', 'Where': '어디', 'Who': '누구', 'Guests': '손님',
    'Comments': '댓글', 'Contact Us': '문의하기',
    // Categories
    'Adventure': '모험', 'Nature': '자연', 'Music': '음악', 'Food': '맛집', 'Culture': '문화', 'Water': '수상',
    // Footer
    'Recommended on': '추천', 'Excellent': '우수',
    'Airport transfers': '공항 이동', 'All airport transfers': '모든 공항 이동', 'Book with your AI assistant': 'AI 어시스턴트로 예약', 'Company': '회사', 'Resources': '리소스', 'Destinations': '여행지', 'Connect': '연결', 'Find us on': '다음에서 찾아보세요',
    'About': '소개', 'Careers': '채용', 'Press': '보도자료', 'Blog': '블로그',
    'Help Center': '고객센터', 'Safety': '안전', 'Accessibility': '접근성', 'Gift Cards': '기프트카드',
    'Privacy Policy': '개인정보처리방침', 'Terms of Service': '이용약관', 'Cookie Preferences': '쿠키 설정',
    'All rights reserved.': '모든 권리 보유.',
    'Full day': '종일',
    // Dominican Republic: the home page
    'Discover the': '새롭게 만나는', 'Dominican Republic': '도미니카 공화국',
    'Private airport rides and tours, run with the people who know the country best.': '투어와 프라이빗 공항 이동을 이 나라를 가장 잘 아는 사람들과 함께합니다.',
    'More experiences': '더 많은 체험', 'See all experiences': '모든 체험 보기',
    'Watch the tours': '투어 영상 보기', 'Trending Now': '지금 인기', 'Most booked': '예약 1위', 'All experiences': '모든 체험', 'Load more': '더 보기', 'more': '개 더',
    'The authenticity of local culture.': '현지 문화 그대로의 진정성.', 'Booked in minutes, run by a local partner.': '몇 분이면 예약 완료, 현지 파트너가 운영합니다.', 'The comfort of a private driver.': '전용 기사의 편안함.', 'Local drivers and guides': '현지 기사와 가이드',
    'Flexible cancellation': '유연한 취소',
    // Ready-made days (the home page rail and the itinerary)
    'Ready-made days': '하루 패키지', 'Whole days, already planned': '미리 짜 둔 하루 일정',
    'Two or three experiences run back to back, in the right order, driven door to door. Book a ready-made day or build your own, you decide.': '2~3가지 체험을 알맞은 순서로 이어서 즐기고, 이동은 문 앞에서 문 앞까지입니다. 하루 패키지를 예약하거나 직접 짜 보세요. 선택은 자유입니다.',
    'Adding a ready-made day replaces {tour} in your itinerary.': '하루 패키지를 추가하면 일정에 있는 {tour} 대신 들어갑니다.',
    'Adding a ready-made day replaces the {n} tours in your itinerary.': '하루 패키지를 추가하면 일정에 있는 투어 {n}개 대신 들어갑니다.',
    'Your itinerary is {day}, a ready-made day.': '내 일정은 하루 패키지 ‘{day}’입니다.', 'Your itinerary holds {n} ready-made days.': '내 일정에 하루 패키지가 {n}개 있습니다.',
    'Includes the tour in your itinerary, as one day.': '내 일정의 투어를 하루 일정으로 포함합니다.',
    'Includes both tours in your itinerary, as one day.': '내 일정의 투어 두 개를 하루 일정으로 포함합니다.',
    'Includes the {n} tours in your itinerary, as one day.': '내 일정의 투어 {n}개를 하루 일정으로 포함합니다.',
    'Replaces {tours} in your itinerary.': '일정에 있는 {tours} 대신 들어갑니다.', 'and': '및', 'in one day': '가지를 하루에', 'Add this day': '이 일정 추가', '✓ Added': '✓ 추가됨',
    'Remove': '삭제', 'Adding a single tour replaces your ready-made day.': '투어를 하나만 추가하면 하루 패키지가 대체됩니다.',
    'Adding a single tour replaces your ready-made days.': '투어를 하나만 추가하면 하루 패키지들이 대체됩니다.',
    // Food stops (shown once lib/eats has any)
    'Food & Culture': '음식과 문화', 'A Taste of the Island': '섬의 맛', 'Free stop': '무료 경유', 'Choose a tour': '투어 선택', 'Day is full': '하루 일정이 가득 참',
    'Off your route': '경로에서 벗어남', '✓ On your route': '✓ 경로에 추가됨', '+ Add to itinerary': '+ 일정에 추가', 'Food stops': '맛집 경유', 'free': '무료',
    'Free roadside stops, your driver builds them into your route. They ride along your tours and stay near them, so no stop adds a drive to the day.': '길가의 무료 경유지로, 기사가 경로에 넣어 드립니다. 투어 동선 위나 근처에 있어 경유한다고 이동 시간이 늘지 않습니다.',
    // Navigation and search
    'Secure checkout': '안전한 결제', 'Resorts · airport transfers': '리조트 · 공항 이동', 'Airport transfer from': '공항 이동:', 'Tours': '투어', 'Results': '검색 결과',
    'Tour': '투어', 'No destinations found': '여행지를 찾을 수 없습니다', 'Start your search': '검색 시작', 'Transfers': '공항 이동', 'Trip': '여행', 'Where to?': '어디로 가세요?',
    'Search': '검색', 'Your itinerary': '내 일정', 'Currency': '통화', 'Profile': '프로필', 'Sign in': '로그인',
    // Explore
    'The Dominican Republic, beyond the resort': '리조트 너머의 도미니카 공화국', 'Puerto Plata tours and day trips': 'Puerto Plata 투어와 당일 여행',
    'Every tour we sell, private for your group, with pickup at your hotel or cruise terminal included in the price. Filter by what you feel like doing or by where you are staying.': '저희가 판매하는 모든 투어입니다. 일행만을 위한 프라이빗 투어이며, 호텔 또는 크루즈 터미널 픽업이 요금에 포함되어 있습니다. 하고 싶은 활동이나 숙소 위치로 골라 보세요.',
    'Search experiences...': '체험 검색...', 'Where are you staying?': '어디에 묵으시나요?', 'Staying in': '숙소:', 'Clear filters': '필터 초기화',
    // Tour pages and cards
    'New': '신규', 'Not booked online from': '온라인 예약 불가 지역:', 'Added': '추가됨', 'Get a price': '가격 문의', 'Book this instead': '이 투어로 변경',
    'In your trip': '여행에 담김', 'Not taking bookings right now.': '현재 예약을 받지 않습니다.', 'See other tours': '다른 투어 보기', 'Price by where you stay': '숙소 위치별 가격',
    'Full policy': '전체 정책', 'All details, ages and what to bring': '상세 정보, 연령, 준비물 모두 보기', 'All details and ages': '상세 정보, 연령 모두 보기', 'All details and what to bring': '상세 정보, 준비물 모두 보기', 'All details': '상세 정보 모두 보기',
    'No comments yet. Be the first below.': '아직 댓글이 없습니다. 아래에 첫 댓글을 남겨 주세요.', 'Reply': '답글', 'Replaces your day': '하루 일정 대체', 'Another day': '다른 날',
    // Where the guest is staying (the price line and the area sheet)
    'Change': '변경', 'where you are staying': '숙소 위치', 'to': '~', 'by where you stay': '(숙소 위치별)', 'See your price': '내 가격 보기',
    'choose where you are staying': '숙소 위치를 선택하세요', 'Staying in Puerto Plata': '숙소: Puerto Plata',
    'Tap your area to add it at that price.': '지역을 탭하면 해당 가격으로 추가됩니다.',
    'Nothing is charged until you pay at checkout.': '결제 단계에서 결제하기 전까지 요금이 청구되지 않습니다.', 'Staying elsewhere? Email': '다른 곳에 묵으시나요? 가격은 이메일',
    'for a price.': '로 문의해 주세요.', 'Not booked online': '온라인 예약 불가', 'Close': '닫기',
    // Itinerary and checkout
    'Your Itinerary': '내 일정', 'Subtotal': '소계', 'Total': '합계', 'Continue to checkout': '결제하기',
    'Flexible cancellation within 48 hrs of booking': '예약 후 48시간 이내 유연한 취소', 'Your trip': '내 여행', 'guest': '명', 'guests': '명', 'Back': '뒤로',
    'Order Summary': '주문 요약', 'Payment': '결제', 'Trip date': '여행 날짜', 'Your details': '예약자 정보', 'Payment Details': '결제 정보', 'Processing...': '처리 중...',
    'Complete Booking': '예약 완료', 'Encrypted & secure': '암호화 및 보안', 'full policy': '전체 정책',
    // Footer
    'Discover the Dominican Republic beyond the resort. Private airport rides and tours, run with the people who know it best.': '리조트 너머의 도미니카 공화국을 만나 보세요. 투어와 프라이빗 공항 이동을 이곳을 가장 잘 아는 사람들과 함께합니다.',
    'Contact us': '문의하기', 'Partner with us': '파트너 제휴', 'Social media': '소셜 미디어',
    // Tours (lib/catalogue.ts): titles
    'Puerto Plata City Tour with Lunch': '점심 포함 Puerto Plata 시티 투어',
    'Puerto Plata City Tour + Cable Car': 'Puerto Plata 시티 투어 + 케이블카',
    'ATV Trail Ride in Puerto Plata': 'Puerto Plata ATV 트레일 라이딩',
    'Damajagua Falls: Climb, Jump & Slide': 'Damajagua 폭포: 클라이밍, 점프 & 슬라이드',
    'Countryside Buggy Ride for Two': '2인 시골 버기카 라이딩',
    'Puerto Plata City Tour': 'Puerto Plata 시티 투어',
    'Puerto Plata City Tour + Zip Line': 'Puerto Plata 시티 투어 + 짚라인',
    'Monkey Park & Plantation': '원숭이 공원 & 농장',
    'Cable Car to Mount Isabel de Torres': '케이블카로 오르는 Isabel de Torres 산',
    'Puerto Plata City Tour + Double ATV': 'Puerto Plata 시티 투어 + 2인승 ATV',
    'Damajagua Falls, Zip Line & Lunch': 'Damajagua 폭포, 짚라인 & 점심',
    'Damajagua Falls + Double ATV': 'Damajagua 폭포 + 2인승 ATV',
    'Damajagua Falls + Puerto Plata City Tour': 'Damajagua 폭포 + Puerto Plata 시티 투어',
    // Tours: the story row's labels (components/ReelStories storyLabel drops a closing " in <Place>" or " from <Place>"), and the durations
    'ATV Trail Ride': 'ATV 트레일 라이딩', '2 hrs': '2시간', '3 hrs': '3시간', '4 hrs': '4시간', '5 hrs': '5시간',
    // Tours: descriptions
    'The fortress, the Amber Museum and the old town, rum, cigar and chocolate stops, then a sit-down Dominican lunch with time to enjoy it.': '요새, 호박 박물관, 구시가지를 둘러보고 럼, 시가, 초콜릿 가게에 들른 뒤, 자리에 앉아 도미니카식 점심을 여유 있게 즐깁니다.',
    "The old town's fortress, amber and cathedral, then the cable car up Mount Isabel de Torres to the Christ statue and the whole bay below.": '구시가지의 요새, 호박 박물관, 대성당을 둘러본 뒤 케이블카를 타고 Isabel de Torres 산의 예수상까지 올라갑니다. 발아래로 Puerto Plata 만 전체가 펼쳐집니다.',
    'A quad of your own on the dirt tracks, mud and river crossings in the countryside behind Puerto Plata, with a guide.': '나만의 ATV를 타고 Puerto Plata 뒤편 시골의 흙길과 진흙탕을 달리고 강을 건넙니다. 가이드가 함께합니다.',
    'Climb the limestone canyon at Damajagua with a park guide, then come back down the falls by jumping into the pools and sliding the rock.': '공원 가이드와 함께 Damajagua의 석회암 협곡을 올라간 뒤, 폭포 웅덩이로 뛰어들고 바위를 미끄러져 내려오며 돌아옵니다.',
    'At the wheel of a two-seat buggy on the dirt roads and muddy tracks outside Puerto Plata, with a stop in the countryside on the way.': '2인승 버기카의 핸들을 잡고 Puerto Plata 외곽의 흙길과 진흙길을 달립니다. 가는 길에 시골에서 잠시 쉬어 갑니다.',
    'Rum, cigars and chocolate where they are made, the Amber Museum and the old town, then the pink street and Umbrella Street for photos.': '럼, 시가, 초콜릿을 만드는 곳을 찾아가고, 호박 박물관과 구시가지를 둘러본 뒤, 핑크 거리와 우산 거리에서 사진을 남깁니다.',
    "The old town's landmarks with your own guide, then a zip line circuit over the green hills outside the city.": '전용 가이드와 함께 구시가지의 명소를 둘러본 뒤, 도시 외곽의 푸른 언덕 위로 짚라인 코스를 탑니다.',
    'Feed the monkeys and photograph them up close as they climb onto your hands, then walk the plantation and meet the other animals.': '원숭이에게 먹이를 주고 손 위로 올라오는 모습을 가까이에서 사진에 담은 뒤, 농장을 걸으며 다른 동물들도 만납니다.',
    'Ride the cable car nearly 800 metres up Mount Isabel de Torres to the Christ statue, the botanical gardens and the view over Puerto Plata bay.': '케이블카를 타고 Isabel de Torres 산을 800m 가까이 올라 예수상과 식물원을 둘러보고, Puerto Plata 만의 전망을 즐깁니다.',
    'See the old town with your own guide, then ride the muddy trails outside the city two to a quad.': '전용 가이드와 함께 구시가지를 둘러본 뒤, 두 사람이 ATV 한 대를 타고 도시 외곽의 진흙길을 달립니다.',
    'Climb and slide the Damajagua waterfalls, fly a zip line circuit, then sit down to a Dominican meal, all in one half day.': 'Damajagua 폭포를 오르고 미끄러져 내려온 뒤 짚라인 코스를 타고, 자리에 앉아 도미니카식 식사를 즐깁니다. 모두 반나절 일정입니다.',
    'The waterfalls of Damajagua first, then two of you share a quad on the trails outside Puerto Plata, in one five-hour outing.': '먼저 Damajagua 폭포를 즐긴 뒤, 두 사람이 ATV 한 대를 함께 타고 Puerto Plata 외곽의 트레일을 달립니다. 모두 5시간 일정입니다.',
    "Jump and slide the Damajagua waterfalls, then dry off on a drive through Puerto Plata's old town and its landmarks.": 'Damajagua 폭포에서 뛰어들고 미끄러진 뒤, 차를 타고 Puerto Plata 구시가지와 명소를 둘러보며 몸을 말립니다.',
  },
}

interface I18nStore {
  lang: Language
  setLang: (lang: Language) => void
  t: (key: string) => string
  formatPrice: (usdPrice: number) => string
}

/**
 * Raw store. Prefer the `useI18n()` hook below in components — reading this
 * directly during render reintroduces the hydration bug it exists to prevent.
 * Exposed for `.persist.rehydrate()` and non-render access.
 */
export const useI18nStore = create<I18nStore>()(
  persist(
    (set, get) => ({
      lang: languages[0],
      setLang: (lang: Language) => set({ lang }),
      t: (key: string) => {
        const { lang } = get()
        const code = lang.code.split('-')[0]
        return T[code]?.[key] || T[lang.code]?.[key] || key
      },
      formatPrice: (usdPrice: number) => {
        const { lang } = get()
        const converted = Math.round(usdPrice * lang.rate)
        return `${lang.currencySymbol}${converted.toLocaleString()}`
      },
    }),
    {
      name: 'mapl-lang',
      // Don't read localStorage during render, SSR and first client render
      // both use the default (USD/English) so there's no hydration mismatch;
      // LayoutShell rehydrates after mount.
      skipHydration: true,
      // Re-derive the full Language from the persisted code against the
      // CURRENT table, so a stale persisted FX rate / currency symbol can
      // never stick, only the user's chosen `code` is authoritative.
      merge: (persisted, current) => {
        const code = (persisted as { lang?: { code?: string } } | undefined)?.lang?.code
        const fresh = code ? languages.find((l) => l.code === code) : undefined
        return { ...current, ...(persisted as object), lang: fresh ?? current.lang }
      },
    }
  )
)

/**
 * Mount-gated view of the language store. Use this in components.
 *
 * Until the calling component has mounted, `t` returns the English key and
 * `formatPrice` formats in USD — exactly what the server rendered. After
 * mount it switches to the persisted language, as an ordinary state update.
 *
 * The gate is PER COMPONENT rather than a single global flag on purpose.
 * Pages inside a Suspense boundary (/explore) hydrate lazily, well after the
 * root has mounted and rehydrated the store. A global flag, or deferring the
 * rehydrate, still leaves those boundaries rendering Spanish against English
 * server HTML. What React actually requires is that each component's own
 * first render matches the server, whenever that render happens, and only a
 * per-component gate guarantees it.
 */
export function useI18n() {
  const store = useI18nStore()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { t: storeT, formatPrice: storeFormatPrice } = store
  const t = useCallback(
    (key: string) => (mounted ? storeT(key) : key),
    [mounted, storeT],
  )
  const formatPrice = useCallback(
    (usdPrice: number) =>
      mounted
        ? storeFormatPrice(usdPrice)
        // Must equal the server's output: languages[0] is USD at rate 1.
        : `${languages[0].currencySymbol}${Math.round(usdPrice).toLocaleString()}`,
    [mounted, storeFormatPrice],
  )

  /** What a price covers, in the guest's language: lib/experiences priceUnitLabel gives "per person" or "up to 2 people". */
  const unit = useCallback(
    (label: string) => {
      const party = /^up to (\d+) people$/.exec(label)
      return party ? t('up to {n} people').replace('{n}', party[1]) : t(label)
    },
    [t],
  )

  /**
   * Money that is ACTUALLY CHARGED. Always USD, always cents.
   *
   * `formatPrice` converts by a hardcoded rate and swaps the currency symbol,
   * which is fine for browsing an indicative catalogue price. It is wrong for
   * anything on a payment screen: Stripe is created with `currency: 'usd'`
   * and charges USD regardless of the site language, so rendering a payable
   * total as "€182" told the buyer they were paying euros at a rate MAPL
   * invented, and the card was then debited a different number in a different
   * currency. Every figure that forms part of the charge uses this.
   */
  const formatUsd = useCallback(
    (usd: number) =>
      `$${(Number.isFinite(usd) ? usd : 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
    [],
  )

  return { ...store, t, unit, formatPrice, formatUsd }
}

// Detect from browser language
export function detectLanguage(): Language {
  if (typeof navigator === 'undefined') return languages[0]
  const bl = navigator.language.toLowerCase()
  const [base, region] = bl.split('-')
  // Spanish from anywhere but Spain is Spanish in dollars, not in euros.
  if (base === 'es' && region && region !== 'es') return languages.find((l) => l.code === 'es-419') ?? languages[0]
  return languages.find((l) => l.code === bl) || languages.find((l) => l.code.split('-')[0] === base) || languages[0]
}

/**
 * The language a first visit opens in, by country. One rule: nobody is shown
 * a currency their country does not use. The table used to put Australia and
 * New Zealand in British pounds, Mexico, Colombia and the rest of Spanish
 * America (and Puerto Rico, which pays in US dollars) in euros, Portugal in
 * Brazilian reais, and Taiwan and Hong Kong in Chinese yuan. A country with
 * no entry here gets English and US dollars, which is what every card is
 * charged in. Anyone can still pick any language from the switcher.
 */
export const COUNTRY_LANGUAGE: Record<string, string> = {
  US: 'en', CA: 'en', AU: 'en', NZ: 'en', TT: 'en', BB: 'en', BS: 'en', PR: 'es-419',
  GB: 'en-gb',
  ES: 'es',
  MX: 'es-419', CO: 'es-419', AR: 'es-419', PE: 'es-419', CL: 'es-419', VE: 'es-419', CU: 'es-419', DO: 'es-419',
  EC: 'es-419', GT: 'es-419', CR: 'es-419', PA: 'es-419', UY: 'es-419', PY: 'es-419', BO: 'es-419', SV: 'es-419', HN: 'es-419', NI: 'es-419',
  FR: 'fr', BE: 'fr',
  DE: 'de', AT: 'de',
  BR: 'pt',
  JP: 'ja',
  CN: 'zh',
  KR: 'ko',
}

// Detect from IP using a same-origin proxy. The browser cannot call
// ipapi.co directly (no CORS headers), so /api/geo forwards server-side.
export async function detectLanguageByIP(): Promise<Language> {
  try {
    const res = await fetch('/api/geo', { signal: AbortSignal.timeout(3000) })
    if (!res.ok) return detectLanguage()
    const data = await res.json()
    const langCode = COUNTRY_LANGUAGE[String(data.country_code ?? '').toUpperCase()] || 'en'
    return languages.find((l) => l.code === langCode) || languages[0]
  } catch {
    return detectLanguage()
  }
}
