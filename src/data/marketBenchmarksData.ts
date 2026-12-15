import type {
  KnownVehicleIssue,
  MarketSnapshot,
  OfficialSicFasecoldaVehicle,
  YearMarketBenchmark
} from '../types/vehicle';

export interface CuratedMarketBenchmarkProfile {
  streetMultiplier: number; // Relación típica precio calle vs retención teórica Fasecolda
  quartileSpreadPct: number; // Dispersión P25-P75 respecto a la mediana
  avgSaleDays?: number;
  sampleScale?: number; // Factor de densidad de oferta en portales colombianos
  warrantySummary?: string;
  strengths?: string[];
  knownIssues: KnownVehicleIssue[];
}

const REFERENCE_YEARS = [2021, 2022, 2023, 2024, 2025] as const;

const BRAND_WARRANTY_DEFAULTS: Record<string, string> = {
  Toyota: '5 años o 120.000 km (8 años / 160.000 km en sistema híbrido)',
  Kia: '7 años o 150.000 km transferible en Colombia',
  Hyundai: '7 años o 140.000 km en red oficial Colombia',
  Suzuki: '3 años o 100.000 km (respaldo nacional Derco)',
  Mazda: '3 años sin límite de kilometraje en Colombia',
  Renault: '2 a 3 años o 100.000 km según versión y plan de entrega',
  Chevrolet: '3 a 5 años o 100.000 km en red nacional Colmotores',
  Nissan: '3 años o 100.000 km en concesionarios autorizados',
  Volkswagen: '3 años o 100.000 km en red oficial VW Colombia',
  BYD: '6 años o 150.000 km vehículo / 8 años en batería Blade',
  Ford: '3 años o 100.000 km (8 años en componentes híbridos)',
  Honda: '3 años o 100.000 km con mantenimiento en red oficial',
  Subaru: '5 años o 100.000 km en Colombia',
  Volvo: '3 años sin límite de km (8 años / 160.000 km en batería)',
  RAM: '3 años o 100.000 km en red Astara / Stellantis',
  BMW: '2 años sin límite de kilometraje (extensible en planes oficiales)',
  'Mercedes-Benz': '2 a 3 años sin límite de kilometraje en red autorizada',
  Audi: '2 a 3 años sin límite de kilometraje en red Porsche Colombia',
  JAC: '5 años o 100.000 km (8 años en batería de tracción)',
  MG: '6 años o 120.000 km (8 años en batería de alto voltaje)',
  Chery: '5 años o 150.000 km (8 años en componentes híbridos)',
  Jeep: '3 años o 100.000 km en red oficial Stellantis',
  Mitsubishi: '3 años o 100.000 km en red Motorysa Colombia',
  Isuzu: '3 años o 100.000 km uso comercial/particular'
};

export const MARKET_BENCHMARKS_BY_CODE: Record<string, CuratedMarketBenchmarkProfile> = {
  // === ECONÓMICOS / ENTRADA ===
  'FAS-REN-KWD-OUT': {
    streetMultiplier: 0.96,
    quartileSpreadPct: 0.065,
    sampleScale: 1.35,
    knownIssues: [
      {
        titulo: 'Vibración en ralentí del tricilíndrico 1.0L',
        detalle: 'Verificar estado de soportes de motor y embrague; en uso urbano intenso suele requerir cambio prematuro de kit de clutch hacia los 45.000 km.',
        gravedad: 'leve'
      },
      {
        titulo: 'Desgaste temprano de frenos delanteros y rodamientos',
        detalle: 'Los discos delanteros sólidos pueden alabearse en descensos prolongados si no se frena con motor.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-KIA-PIC-125': {
    streetMultiplier: 1.02,
    quartileSpreadPct: 0.055,
    sampleScale: 1.45,
    knownIssues: [
      {
        titulo: 'Caja automática de 4 velocidades de relación larga',
        detalle: 'Revisar cambios de aceite ATF cada 50.000 km para evitar tirones entre 1ª y 2ª marcha en tráfico pesado.',
        gravedad: 'leve'
      },
      {
        titulo: 'Suspensión trasera firme y desgaste de bieletas',
        detalle: 'En calles con baches frecuentes conviene revisar bujes de eje trasero y bieletas de barra estabilizadora.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-KIA-PIC-XLI': {
    streetMultiplier: 1.01,
    quartileSpreadPct: 0.055,
    sampleScale: 1.35,
    knownIssues: [
      {
        titulo: 'Desgaste de embrague en pendientes urbanas',
        detalle: 'En ciudades como Medellín, Manizales o Bogotá, comprobar que el pedal no esté duro o patinando en arrancadas.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Ruidos de ajuste en bandeja trasera y plásticos',
        detalle: 'Típico de citycar tras 40.000 km en adoquín o destapado; fácilmente corregible con empaques.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-SUZ-SWF-MHEV': {
    streetMultiplier: 1.03,
    quartileSpreadPct: 0.055,
    sampleScale: 1.3,
    knownIssues: [
      {
        titulo: 'Batería auxiliar de iones de litio 12V (ISG)',
        detalle: 'Comprobar estado de carga del sistema SHVS; dejar el vehículo quieto más de 3 semanas puede descargar la batería principal.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Altura libre al suelo ajustada para resaltos altos',
        detalle: 'Inspeccionar el babero delantero inferior y el protector del cárter por roces en policías acostados.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-SUZ-SPR-GL': {
    streetMultiplier: 0.96,
    quartileSpreadPct: 0.065,
    sampleScale: 1.2,
    knownIssues: [
      {
        titulo: 'Sensibilidad a vientos laterales en carretera',
        detalle: 'Su carrocería alta y estrecha exige revisar alineación, amortiguadores y presión correcta de llantas.',
        gravedad: 'leve'
      },
      {
        titulo: 'Historial de uso intensivo en plataformas',
        detalle: 'Validar concordancia entre kilometraje del odómetro, desgaste de timón/pedales y peritaje de chasis.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-VW-POL-TRK': {
    streetMultiplier: 0.98,
    quartileSpreadPct: 0.06,
    sampleScale: 1.15,
    knownIssues: [
      {
        titulo: 'Sensores ABS y bobinas de encendido',
        detalle: 'Revisar escáner OBD2 por códigos esporádicos en sensores de rueda y usar bujías originales.',
        gravedad: 'leve'
      },
      {
        titulo: 'Desgaste de bujes de tijera delantera',
        detalle: 'En vías deterioradas los bujes traseros de tijera MQB pueden generar golpeteo seco.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-CHV-JOY-SED': {
    streetMultiplier: 0.95,
    quartileSpreadPct: 0.065,
    sampleScale: 1.3,
    knownIssues: [
      {
        titulo: 'Correa de repartición y bomba de agua cada 50.000 km',
        detalle: 'Motor 1.4L SOHC usa correa dentada; su ruptura causa daño grave en válvulas si no hay factura de cambio oportuno.',
        gravedad: 'critica'
      },
      {
        titulo: 'Fugas menores en empaque tapa válvulas y termostato',
        detalle: 'Inspeccionar depósito de refrigerante y cuerpo plástico del termostato por fisuras por temperatura.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-REN-STP-INT': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 1.4,
    knownIssues: [
      {
        titulo: 'Bobinas independientes y cuerpo de aceleración',
        detalle: 'El motor H4M/HR16DE puede presentar ralentí inestable si no se limpia el cuerpo de aceleración cada 30.000 km.',
        gravedad: 'leve'
      },
      {
        titulo: 'Desgaste de rótulas y terminales de dirección',
        detalle: 'Por su uso frecuente en carretera destapada, revisar holguras en el tren delantero en elevador.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-REN-SAN-INT': {
    streetMultiplier: 0.99,
    quartileSpreadPct: 0.06,
    sampleScale: 1.35,
    knownIssues: [
      {
        titulo: 'Filtración de humedad en farolas o baúl',
        detalle: 'Comprobar empaques de stops traseros y desagües del torpedo parabrisas.',
        gravedad: 'leve'
      },
      {
        titulo: 'Soportes de caja y retenedor de cigüeñal',
        detalle: 'Verificar ausencia de rezume de aceite entre motor y transmisión al levantar el carro.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-REN-LOG-INT': {
    streetMultiplier: 0.98,
    quartileSpreadPct: 0.065,
    sampleScale: 1.4,
    knownIssues: [
      {
        titulo: 'Posible uso previo como vehículo corporativo o plataforma',
        detalle: 'Examinar desgaste de tapicería trasera, manijas y registro histórico en RUNT.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Bujes de barra estabilizadora y amortiguadores',
        detalle: 'Por su gran baúl suele cargarse pesado; revisar vencimiento de espirales traseros.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-HYU-I10-SED': {
    streetMultiplier: 0.99,
    quartileSpreadPct: 0.06,
    sampleScale: 1.2,
    knownIssues: [
      {
        titulo: 'Juego en columna de dirección eléctrica (MDPS)',
        detalle: 'Un pequeño acople de caucho (coppling) en la caña puede generar clack al girar en parado; repuesto económico.',
        gravedad: 'leve'
      },
      {
        titulo: 'Embrague en versiones mecánicas de uso urbano',
        detalle: 'Probar acople suave sin trepidación al arrancar en loma.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-HYU-HB20-ACT': {
    streetMultiplier: 0.99,
    quartileSpreadPct: 0.06,
    sampleScale: 1.2,
    knownIssues: [
      {
        titulo: 'Altura delantera baja para rampas empinadas',
        detalle: 'Revisar parte inferior del bómper y radiador de aire acondicionado por golpes en parqueaderos.',
        gravedad: 'leve'
      },
      {
        titulo: 'Sensores de oxígeno por gasolina corriente de baja calidad',
        detalle: 'Escanear códigos de mezcla y verificar mantenimiento de inyectores cada 40.000 km.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-RAM-700-BGH': {
    streetMultiplier: 0.99,
    quartileSpreadPct: 0.065,
    sampleScale: 1.05,
    knownIssues: [
      {
        titulo: 'Sobreesfuerzo de embrague en unidades cargadas',
        detalle: 'Verificar si trabajó con peso cercano al límite (650 kg) en zonas montañosas.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Desgaste en ballestas y bujes traseros de carga',
        detalle: 'Inspeccionar el platón por abolladuras estructurales o corrosión bajo el recubrimiento plástico.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-CHV-N400-VAN': {
    streetMultiplier: 0.94,
    quartileSpreadPct: 0.075,
    sampleScale: 0.95,
    knownIssues: [
      {
        titulo: 'Desgaste acelerado por trabajo logístico continuo',
        detalle: 'Revisar diferencial trasero, crucetas de cardán y compresión de cilindros antes de comprar.',
        gravedad: 'critica'
      },
      {
        titulo: 'Sistema de refrigeración bajo tráfico pesado con carga',
        detalle: 'Comprobar operación de electroventilador y limpieza de radiador.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-REN-KAN-EXP': {
    streetMultiplier: 0.95,
    quartileSpreadPct: 0.07,
    sampleScale: 0.9,
    knownIssues: [
      {
        titulo: 'Corredera de puerta lateral y cerraduras traseras',
        detalle: 'En flotas de reparto los rieles y rodamientos de puerta corrediza sufren desgaste frecuente.',
        gravedad: 'leve'
      },
      {
        titulo: 'Tren delantero y suspensión trasera de carga',
        detalle: 'Verificar axiales, terminales y amortiguadores traseros por sobrecarga en entregas urbanas.',
        gravedad: 'moderada'
      }
    ]
  },

  // === SEDANES Y HATCHBACKS MEDIOS ===
  'FAS-CHV-ONX-TUR': {
    streetMultiplier: 0.98,
    quartileSpreadPct: 0.06,
    sampleScale: 1.4,
    knownIssues: [
      {
        titulo: 'Correa de repartición húmeda bañada en aceite',
        detalle: 'Punto crítico: exigir facturas de aceite sintético especificación Dexos1 Gen 3; usar otro aceite degrada la correa y tapa el colador.',
        gravedad: 'critica'
      },
      {
        titulo: 'Sensibilidad a gasolina corriente en clima cálido',
        detalle: 'El motor 1.0 Turbo puede presentar cascabeleo o fallo de bobinas si no se usa combustible de buen octanaje.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-CHE-ONX-HB': {
    streetMultiplier: 0.99,
    quartileSpreadPct: 0.06,
    sampleScale: 1.25,
    knownIssues: [
      {
        titulo: 'Mantenimiento estricto de correa húmeda',
        detalle: 'Confirmar historial de cambios de aceite cada 7.500 km máximo y revisar estado visual de la correa por tapa de llenado.',
        gravedad: 'critica'
      },
      {
        titulo: 'Llantas de perfil bajo en versión RS',
        detalle: 'Inspeccionar rines y costados de llantas por chichones causados por huecos.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-NIS-VER-EXC': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 1.3,
    knownIssues: [
      {
        titulo: 'Cambio de fluido de transmisión CVT NS-3',
        detalle: 'Exigir cambio de aceite de caja CVT cada 45.000 km; sin mantenimiento aparecen zumbidos o pérdida de empuje.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Sensor de radar frontal de frenado autónomo',
        detalle: 'Si tuvo golpe frontal menor, verificar que el radar tras el emblema esté calibrado y sin errores en tablero.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-MAZ-2-GTLX': {
    streetMultiplier: 1.03,
    quartileSpreadPct: 0.055,
    sampleScale: 1.4,
    knownIssues: [
      {
        titulo: 'Mecanismo de espejos retrovisores abatibles',
        detalle: 'El piñón plástico interno suele fatigarse con humedad o lavados a presión; fácil de reparar.',
        gravedad: 'leve'
      },
      {
        titulo: 'Sensibilidad del sistema i-Stop con batería desgastada',
        detalle: 'Requiere batería EFB específica; una batería convencional genera alertas en el tablero.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-TOY-YAR-XLS': {
    streetMultiplier: 1.04,
    quartileSpreadPct: 0.055,
    sampleScale: 1.2,
    knownIssues: [
      {
        titulo: 'Mantenimiento preventivo de fluido CVT',
        detalle: 'Aunque es muy confiable, el aceite de la transmisión debe reemplazarse cada 50.000-60.000 km en topografía colombiana.',
        gravedad: 'leve'
      },
      {
        titulo: 'Despeje delantero moderado',
        detalle: 'Revisar protectores plásticos inferiores por raspones en rampas y vías rurales.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-VW-VIR-TSI': {
    streetMultiplier: 0.97,
    quartileSpreadPct: 0.065,
    sampleScale: 1.05,
    knownIssues: [
      {
        titulo: 'Bomba de agua y carcasa de termostato TSI',
        detalle: 'Verificar si presenta leves fugas de refrigerante alrededor de los 60.000 km.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Requerimiento de gasolina Extra para motor turbo',
        detalle: 'Inspeccionar inyectores de inyección directa y acumulación de carbón en válvulas de admisión.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-KIA-K3-GT': {
    streetMultiplier: 1.01,
    quartileSpreadPct: 0.06,
    sampleScale: 1.25,
    knownIssues: [
      {
        titulo: 'Actualizaciones de software en pantalla multimedia',
        detalle: 'Verificar conectividad inalámbrica Apple CarPlay/Android Auto sin desconexiones.',
        gravedad: 'leve'
      },
      {
        titulo: 'Protección inferior en guardabarros y bómper',
        detalle: 'Revisar clips plásticos inferiores y alineación de sensores de parqueo.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-MAZ-3-TRG': {
    streetMultiplier: 1.02,
    quartileSpreadPct: 0.06,
    sampleScale: 1.25,
    knownIssues: [
      {
        titulo: 'Perfil bajo de llantas R18 propenso a baches',
        detalle: 'Revisar rines por rectificaciones y llantas por deformaciones laterales.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Desgaste de pastillas de freno y freno de parqueo eléctrico',
        detalle: 'El cambio de pastillas traseras requiere activar modo servicio electrónico para no dañar el caliper.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-NIS-SEN-EXC': {
    streetMultiplier: 0.97,
    quartileSpreadPct: 0.065,
    sampleScale: 1.0,
    knownIssues: [
      {
        titulo: 'Servicio periódico a transmisión Xtronic CVT',
        detalle: 'Indispensable historial de cambio de fluido NS-3 cada 45.000 km para mantener suavidad y durabilidad.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Sensibilidad de llantas perfil 45 en vías irregulares',
        detalle: 'Comprobar rines de 17 o 18 pulgadas y alineación de eje trasero multilink.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-HON-CIV-TRG': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 0.85,
    knownIssues: [
      {
        titulo: 'Dilución de aceite en trayectos ultra cortos (1.5T)',
        detalle: 'En motores turbo de inyección directa, revisar nivel y olor del aceite y mantener cambios cada 7.500 km.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Repuestos de carrocería importados de costo medio-alto',
        detalle: 'Validar cobertura de póliza todo riesgo por precio de farolas LED y radar Honda Sensing.',
        gravedad: 'leve'
      }
    ]
  },

  // === ELÉCTRICOS E HÍBRIDOS ===
  'FAS-BYD-SGL-380': {
    streetMultiplier: 0.96,
    quartileSpreadPct: 0.065,
    sampleScale: 1.35,
    knownIssues: [
      {
        titulo: 'Tiempos de espera en latonería y vidrios de reemplazo',
        detalle: 'Por su rápido volumen de ventas, ciertos repuestos estéticos pueden tardar varias semanas en importación.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Desgaste de llantas y batería auxiliar de 12V',
        detalle: 'Verificar salud de batería Blade (SOH > 94%) y revisar si la batería auxiliar de 12V ha sido reemplazada.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-BYD-DOL-MIN': {
    streetMultiplier: 0.95,
    quartileSpreadPct: 0.07,
    sampleScale: 1.15,
    knownIssues: [
      {
        titulo: 'Protección inferior del paquete de baterías',
        detalle: 'Subir a elevador para descartar golpes fuertes o abolladuras en el escudo metálico inferior.',
        gravedad: 'critica'
      },
      {
        titulo: 'Batería de 12V descargada por accesorios en espera',
        detalle: 'Comprobar estado de carga del sistema auxiliar y actualización de software DiLink.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-JAC-E10X-EV': {
    streetMultiplier: 0.92,
    quartileSpreadPct: 0.08,
    sampleScale: 0.85,
    knownIssues: [
      {
        titulo: 'Reducción de autonomía real en clima frío o subidas',
        detalle: 'En ascensos como La Línea o Las Palmas, la autonomía efectiva baja un 25-30% frente al ciclo NEDC.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Freno regenerativo y pastillas por baja utilización',
        detalle: 'Comprobar que los discos delanteros no presenten óxido severo o vibración por poco uso.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-SUZ-FRX-BST': {
    streetMultiplier: 1.01,
    quartileSpreadPct: 0.06,
    sampleScale: 1.2,
    knownIssues: [
      {
        titulo: 'Batería de litio MHEV bajo el asiento del pasajero',
        detalle: 'Evitar inundaciones profundas que puedan comprometer el módulo eléctrico de 12V.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Ajuste de molduras plásticas y bandeja trasera',
        detalle: 'Revisar fijaciones de paso de rueda y ruidos leves en vías empedradas.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-SUZ-GV-HEV': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 1.1,
    knownIssues: [
      {
        titulo: 'Respuesta justa del motor 1.5L en adelantamientos cargado',
        detalle: 'Probar el vehículo en pendiente con 4 ocupantes para confirmar que el desempeño cumple expectativas.',
        gravedad: 'leve'
      },
      {
        titulo: 'Estado del módulo ISG y batería auxiliar de litio',
        detalle: 'Exigir escaneo de sistema híbrido ligero en concesionario autorizado.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-TOY-COR-HEV': {
    streetMultiplier: 1.05,
    quartileSpreadPct: 0.055,
    sampleScale: 1.25,
    knownIssues: [
      {
        titulo: 'Limpieza del filtro de ventilación de la batería híbrida',
        detalle: 'Ubicado bajo el asiento trasero; si se obstruye con pelusa o pelo de mascota reduce vida útil de batería.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Altura baja delantera para vías secundarias',
        detalle: 'Inspeccionar el faldón delantero y cárter inferior por golpes contra andenes.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-TOY-COR-CRS': {
    streetMultiplier: 1.06,
    quartileSpreadPct: 0.05,
    sampleScale: 1.45,
    knownIssues: [
      {
        titulo: 'Rejilla de enfriamiento de batería híbrida bajo banca trasera',
        detalle: 'Requiere limpieza cada 15.000 km; obstrucción genera sobrecalentamiento de celdas en clima cálido.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Costo elevado de póliza todo riesgo y hurto de espejos',
        detalle: 'Verificar grabación de autopartes y cobertura de seguro ante alta demanda comercial del modelo.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-KIA-NIR-HEV': {
    streetMultiplier: 1.01,
    quartileSpreadPct: 0.06,
    sampleScale: 1.15,
    knownIssues: [
      {
        titulo: 'Actuador de embrague hidráulico de caja DCT',
        detalle: 'Verificar fluido del actuador de doble embrague cada 30.000 km para evitar tirones al acoplar motor térmico.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Estado de batería auxiliar integrada',
        detalle: 'Comprobar que el botón de reseteo 12V funcione correctamente y no haya descargas parásitas.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-HYU-KON-HEV': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 1.05,
    knownIssues: [
      {
        titulo: 'Mantenimiento de transmisión DCT de 6 velocidades',
        detalle: 'Comprobar cambios suaves en tráfico lento; en lomas prolongadas evitar sostener el carro con el acelerador.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Farolas integradas en esquinas de bómper',
        detalle: 'Su ubicación baja las hace vulnerables a toques de parqueo y su reposición LED es costosa.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-CHY-TIG4-PRO': {
    streetMultiplier: 0.93,
    quartileSpreadPct: 0.075,
    sampleScale: 0.95,
    knownIssues: [
      {
        titulo: 'Consistencia de caja CVT y temperatura en trancón',
        detalle: 'Validar historial de cambio de aceite CVT y respuesta sin patinamientos en pendiente.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Disponibilidad de repuestos específicos de carrocería',
        detalle: 'Confirmar stock local con el concesionario antes de asumir reparaciones de latonería.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-MG-ZS-EV': {
    streetMultiplier: 0.92,
    quartileSpreadPct: 0.08,
    sampleScale: 0.9,
    knownIssues: [
      {
        titulo: 'Puerto de carga frontal expuesto a golpes leves',
        detalle: 'Verificar cierre hermético de la compuerta de carga Tipo 2/CCS2 y ausencia de humedad en pines.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Software de infoentretenimiento y sensores TPMS',
        detalle: 'Comprobar calibración de sensores de presión y respuesta de pantalla central.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-BYD-YUAN-PL': {
    streetMultiplier: 0.94,
    quartileSpreadPct: 0.07,
    sampleScale: 1.1,
    knownIssues: [
      {
        titulo: 'Desgaste rápido de neumáticos delanteros',
        detalle: 'Los 204 HP de torque instantáneo aceleran el desgaste en ejes motrices si no se rotan cada 10.000 km.',
        gravedad: 'leve'
      },
      {
        titulo: 'Espera en repuestos de carrocería y sensores ADAS',
        detalle: 'Revisar historial de siniestralidad y funcionamiento de cámaras 360°.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-BYD-SNG-DMI': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 1.2,
    knownIssues: [
      {
        titulo: 'Doble mantenimiento: tren eléctrico y motor térmico 1.5L',
        detalle: 'Aunque ande en modo eléctrico, el aceite del motor a gasolina debe cambiarse al menos 1 vez al año.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Inspección de bajos de batería Blade PHEV',
        detalle: 'Comprobar que no existan raspaduras profundas en el piso protector de batería.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-TOY-RAV-HEV': {
    streetMultiplier: 1.06,
    quartileSpreadPct: 0.05,
    sampleScale: 1.25,
    knownIssues: [
      {
        titulo: 'Corrosión en conector de cable de alto voltaje trasero (Cablegate)',
        detalle: 'En zonas muy húmedas o costeras, inspeccionar protector del conector naranja del motor eléctrico trasero E-Four.',
        gravedad: 'critica'
      },
      {
        titulo: 'Filtro de refrigeración de batería híbrida',
        detalle: 'Verificar limpieza periódica de rejilla bajo el asiento posterior.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-VOL-EX30-EXT': {
    streetMultiplier: 0.95,
    quartileSpreadPct: 0.07,
    sampleScale: 1.05,
    knownIssues: [
      {
        titulo: 'Dependencia total de pantalla central y bugs OTA',
        detalle: 'Confirmar que tenga la última versión de software Volvo para evitar reinicios de pantalla o falsas alertas.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Llantas de alto costo y desgaste en eje trasero',
        detalle: 'Por sus 272 HP traseros, verificar profundidad homogénea de labrado.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-FOR-ESC-TIT': {
    streetMultiplier: 0.96,
    quartileSpreadPct: 0.07,
    sampleScale: 1.0,
    knownIssues: [
      {
        titulo: 'Campañas de seguridad en enfriamiento de motor / batería',
        detalle: 'Consultar por VIN en concesionario Ford Colombia que todos los recalls de software y ventilación estén aplicados.',
        gravedad: 'critica'
      },
      {
        titulo: 'Ajustes de plásticos en compuerta trasera eléctrica',
        detalle: 'Verificar apertura y cierre motorizado sin ruidos o desalineación.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-SUB-FOR-ESY': {
    streetMultiplier: 0.99,
    quartileSpreadPct: 0.06,
    sampleScale: 0.95,
    knownIssues: [
      {
        titulo: 'Mantenimiento de válvula de cuerpo CVT Lineartronic',
        detalle: 'Cambiar aceite CVT original Subaru cada 50.000 km; reparaciones de caja fuera de garantía son costosas.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Limpieza y calibración de cámaras EyeSight',
        detalle: 'Si se cambió el panorámico, debe instalarse vidrio original y recalibrar EyeSight.',
        gravedad: 'moderada'
      }
    ]
  },

  // === SUVs COMPACTAS ===
  'FAS-REN-DUS-13T': {
    streetMultiplier: 1.01,
    quartileSpreadPct: 0.06,
    sampleScale: 1.5,
    knownIssues: [
      {
        titulo: 'Carcasa de termostato plástica en motor 1.3 Turbo',
        detalle: 'Inspeccionar nivel de refrigerante y posibles microfugas en la carcasa del termostato alrededor de los 50.000 km.',
        gravedad: 'critica'
      },
      {
        titulo: 'Desgaste de cardán 4x4 y crucetas en uso off-road',
        detalle: 'Comprobar vibraciones por debajo del piso a 80 km/h y revisar fuelles de semiejes.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-REN-KRD-PRE': {
    streetMultiplier: 0.99,
    quartileSpreadPct: 0.06,
    sampleScale: 1.15,
    knownIssues: [
      {
        titulo: 'Caja doble embrague húmeda EDC de 6 marchas',
        detalle: 'Verificar suavidad al arrancar en loma y cumplimiento estricto de mantenimiento de transmisión.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Actualizaciones iniciales de multimedia OpenR',
        detalle: 'Validar funcionamiento de cámaras 360° y asistencias ADAS sin errores intermitentes.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-CHV-TRK-PRE': {
    streetMultiplier: 0.98,
    quartileSpreadPct: 0.06,
    sampleScale: 1.35,
    knownIssues: [
      {
        titulo: 'Correa húmeda de motor 1.2 Turbo Ecotec',
        detalle: 'Exigir comprobantes de aceite Dexos1 Gen 3; el aceite incorrecto desintegra la correa y compromete la bomba de vacío.',
        gravedad: 'critica'
      },
      {
        titulo: 'Cortina de techo panorámico y drenajes',
        detalle: 'Probar apertura completa del sunroof y descartar manchas de humedad en el techo interior.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-NIS-KCK-EXC': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 1.3,
    knownIssues: [
      {
        titulo: 'Mantenimiento de caja Xtronic CVT cada 45.000 km',
        detalle: 'Revisar historial de cambio de aceite CVT NS-3; los recalentamientos en montaña ocurren con fluido degradado.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Bujes de cuna delantera y amortiguadores traseros',
        detalle: 'Revisar golpeteos suaves en paso de resaltos urbanos.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-VW-TCR-TSI': {
    streetMultiplier: 0.98,
    quartileSpreadPct: 0.06,
    sampleScale: 1.2,
    knownIssues: [
      {
        titulo: 'Bomba de agua e inyección directa 1.0 TSI',
        detalle: 'Revisar ausencia de fugas de refrigerante rosa y usar preferiblemente gasolina Extra.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Sonido de plásticos duros en tablero con el tiempo',
        detalle: 'Verificar ajuste de consola central y guías de vidrios eléctricos.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-SUZ-JIM-GLX': {
    streetMultiplier: 1.07,
    quartileSpreadPct: 0.055,
    sampleScale: 1.05,
    knownIssues: [
      {
        titulo: 'Vibración en dirección entre 70-85 km/h (Death Wobble)',
        detalle: 'En unidades modificadas con llantas grandes o suspensión levantada, revisar amortiguador de dirección y pivotes Kingpin.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Uso severo en trocha y sumergido en ríos',
        detalle: 'Inspeccionar aceites de diferenciales delantero/trasero y caja transfer por presencia de agua o barro.',
        gravedad: 'critica'
      }
    ]
  },
  'FAS-KIA-SLT-ZEN': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 1.15,
    knownIssues: [
      {
        titulo: 'Transmisión IVT/automática en ascensos prolongados',
        detalle: 'Comprobar respuesta lineal sin zumbidos ni retraso excesivo al pisar a fondo.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Desgaste de soportes de motor y amortiguadores',
        detalle: 'Inspeccionar fugas de aceite en amortiguadores delanteros hacia los 60.000 km.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-KIA-SNT-ZEN': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 1.25,
    knownIssues: [
      {
        titulo: 'Sensores de parqueo y cámara trasera en lluvia',
        detalle: 'Validar nitidez de cámara y funcionamiento de carga inalámbrica.',
        gravedad: 'leve'
      },
      {
        titulo: 'Frenos delanteros en conducción urbana cargada',
        detalle: 'Revisar espesor de discos y pastillas antes de viajar.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-SUZ-VIT-ALL': {
    streetMultiplier: 1.02,
    quartileSpreadPct: 0.055,
    sampleScale: 1.15,
    knownIssues: [
      {
        titulo: 'Mantenimiento del acople viscoso AllGrip',
        detalle: 'Cambiar aceite de caja transfer y diferencial trasero cada 40.000 km si se usa en trocha o nieve/barro.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Ruidos leves en techo panorámico de versiones GLX',
        detalle: 'Lubricar rieles y limpiar drenajes para evitar crujidos.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-MAZ-CX30': {
    streetMultiplier: 1.04,
    quartileSpreadPct: 0.055,
    sampleScale: 1.5,
    knownIssues: [
      {
        titulo: 'Espejos retrovisores abatibles y batería EFB',
        detalle: 'El motor de plegado del espejo falla por lavado a presión; la batería original suele durar 24-30 meses.',
        gravedad: 'leve'
      },
      {
        titulo: 'Llantas perfil bajo 215/55 R18 vulnerables a baches',
        detalle: 'Revisar abultamientos en flancos de llantas y estado de bujes de suspensión trasera.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-JEP-REN-LNG': {
    streetMultiplier: 0.96,
    quartileSpreadPct: 0.07,
    sampleScale: 0.95,
    knownIssues: [
      {
        titulo: 'Consumo de aceite y refrigeración en motor 1.3T T270',
        detalle: 'Verificar nivel de aceite y ausencia de transpiración en intercambiador de calor.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Costo de repuestos Mopar en colisiones frontales',
        detalle: 'Revisar integridad de soportes de radiador y sensores frontales.',
        gravedad: 'leve'
      }
    ]
  },

  // === SUVs MEDIANAS Y FAMILIARES ===
  'FAS-CHV-CPV-PRE': {
    streetMultiplier: 0.93,
    quartileSpreadPct: 0.075,
    sampleScale: 1.15,
    knownIssues: [
      {
        titulo: 'Temperatura de caja CVT y consumo en ciudad',
        detalle: 'En subidas largas con 7 pasajeros la CVT exige cambios estrictos de fluido cada 40.000 km.',
        gravedad: 'critica'
      },
      {
        titulo: 'Desgaste prematuro de frenos por peso con 3 filas',
        detalle: 'Comprobar alabeo de discos delanteros y espesor de pastillas.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-VW-TAO-HLN': {
    streetMultiplier: 0.96,
    quartileSpreadPct: 0.065,
    sampleScale: 1.0,
    knownIssues: [
      {
        titulo: 'Bomba de agua y consumo de gasolina Extra en 1.4 TSI',
        detalle: 'Inspeccionar mangueras de refrigeración y comprobar mantenimiento con combustible de alto octanaje.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Pastillas traseras de desgaste rápido por control crucero adaptativo',
        detalle: 'El sistema ACC frena principalmente con el eje trasero; revisar estado de pastillas desde los 25.000 km.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-HYU-TUC-NX4': {
    streetMultiplier: 0.98,
    quartileSpreadPct: 0.065,
    sampleScale: 1.15,
    knownIssues: [
      {
        titulo: 'Sensibilidad estética de luces LED paramétricas frontales',
        detalle: 'Cualquier choque menor en parrilla implica reemplazo costoso de módulos LED integrados.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Desempeño moderado del motor 2.0L atmosférico en altura',
        detalle: 'Probar aceleración en subida; revisar historial de mantenimientos para conservar garantía de 7 años.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-MAZ-CX5-SIG': {
    streetMultiplier: 1.03,
    quartileSpreadPct: 0.055,
    sampleScale: 1.3,
    knownIssues: [
      {
        titulo: 'Fugas o fisura de culata en lotes específicos 2.5 Turbo',
        detalle: 'Verificar nivel de refrigerante en frío y ausencia de residuos blancos bajo el colector de escape.',
        gravedad: 'critica'
      },
      {
        titulo: 'Consumo urbano alto en versión Turbo AWD',
        detalle: 'En trancón urbano ronda 24-28 km/galón con gasolina Extra; validar estado de bujías Iridium cada 40.000 km.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-MAZ-CX50-GT': {
    streetMultiplier: 1.01,
    quartileSpreadPct: 0.06,
    sampleScale: 1.0,
    knownIssues: [
      {
        titulo: 'Suspensión más firme con rines de 20 pulgadas',
        detalle: 'Inspeccionar llantas de perfil bajo y rines por impactos en huecos de carretera.',
        gravedad: 'leve'
      },
      {
        titulo: 'Consumo elevado de combustible en uso urbano',
        detalle: 'El motor 2.5L con AWD exige presupuesto de gasolina acorde al segmento.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-FOR-BRO-BGB': {
    streetMultiplier: 0.97,
    quartileSpreadPct: 0.065,
    sampleScale: 1.0,
    knownIssues: [
      {
        titulo: 'Bomba de agua en motor 1.5L EcoBoost 3 cilindros',
        detalle: 'Revisar historial de campañas Ford y presencia de fugas alrededor de la bomba.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Mantenimiento de unidad de transferencia PTU (4x4)',
        detalle: 'Cambiar aceite de PTU y diferencial trasero RDU cada 40.000 km si se usa en destapado.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-KIA-SPT-HEV': {
    streetMultiplier: 1.01,
    quartileSpreadPct: 0.06,
    sampleScale: 1.1,
    knownIssues: [
      {
        titulo: 'Servicio de transmisión automática 6AT y sistema híbrido',
        detalle: 'Exigir libro de revisiones al día en Kia para mantener cobertura de 7 años.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Costo de parrilla y sensores frontales ADAS',
        detalle: 'Comprobar calibración de cámara y radar frontal en peritaje.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-NIS-XTR-EPW': {
    streetMultiplier: 0.98,
    quartileSpreadPct: 0.065,
    sampleScale: 1.0,
    knownIssues: [
      {
        titulo: 'Motor generador 1.5 VC-Turbo de compresión variable',
        detalle: 'Requiere aceite 0W-20 sintético exacto en concesionario para proteger el mecanismo de compresión variable.',
        gravedad: 'critica'
      },
      {
        titulo: 'Complejidad del sistema eléctrico e-4ORCE',
        detalle: 'Exigir escaneo oficial Nissan de inversores y batería de alto voltaje.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-HON-CRV-TRG': {
    streetMultiplier: 1.03,
    quartileSpreadPct: 0.055,
    sampleScale: 1.05,
    knownIssues: [
      {
        titulo: 'Dilución de gasolina en aceite en trayectos fríos (1.5T)',
        detalle: 'Revisar cambios de aceite puntuales cada 7.500 km y verificar limpieza de inyectores.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Servicio de fluido CVT y diferencial trasero AWD',
        detalle: 'Cambiar fluido HCF-2 y Dual Pump Fluid en los intervalos de fábrica.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-TOY-FTN-SW4': {
    streetMultiplier: 1.07,
    quartileSpreadPct: 0.05,
    sampleScale: 1.35,
    knownIssues: [
      {
        titulo: 'Saturación de filtro DPF en uso exclusivamente urbano',
        detalle: 'El motor 2.8 Diésel necesita recorridos en carretera periódicos para regenerar el DPF sin encender testigo.',
        gravedad: 'critica'
      },
      {
        titulo: 'Costo elevado de seguro y riesgo de hurto de autopartes',
        detalle: 'Verificar blindaje o marcación de espejos, farolas y computador; revisar posible historial de blindaje previo.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-TOY-PRD-TXL': {
    streetMultiplier: 1.08,
    quartileSpreadPct: 0.05,
    sampleScale: 1.3,
    knownIssues: [
      {
        titulo: 'Sobrecarga de suspensión y frenos si tuvo blindaje',
        detalle: 'Revisar ficha técnica/RUNT para verificar si fue blindada o desblindada; el peso extra fatiga amortiguadores y bujes.',
        gravedad: 'critica'
      },
      {
        titulo: 'Inyectores y filtro DPF sensibles a ACPM con azufre o agua',
        detalle: 'Exigir escáner de compensación de inyectores y cambio estricto de trampa de agua cada 10.000 km.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-TOY-LC300-GRS': {
    streetMultiplier: 1.08,
    quartileSpreadPct: 0.05,
    sampleScale: 0.85,
    knownIssues: [
      {
        titulo: 'Calidad de combustible diésel en motor V6 Bi-Turbo',
        detalle: 'Los inyectores piezoeléctricos de alta presión exigen diésel limpio y filtros originales cada 10.000 km.',
        gravedad: 'critica'
      },
      {
        titulo: 'Desgaste de frenos y llantas si cuenta con blindaje nivel III-V',
        detalle: 'Confirmar si las modificaciones de suspensión fueron certificadas para el peso adicional.',
        gravedad: 'moderada'
      }
    ]
  },

  // === PICK-UPS 4X4 ===
  'FAS-REN-ORO-OUT': {
    streetMultiplier: 0.99,
    quartileSpreadPct: 0.06,
    sampleScale: 1.2,
    knownIssues: [
      {
        titulo: 'Carcasa plástica de termostato 1.3T y embrague',
        detalle: 'Revisar fugas de refrigerante y estado de clutch si fue usada con carga frecuente.',
        gravedad: 'critica'
      },
      {
        titulo: 'Desgaste en rótulas de suspensión trasera multilink',
        detalle: 'Levantar vehículo para descartar juego en bujes traseros por trocha.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-CHV-MON-PRE': {
    streetMultiplier: 0.98,
    quartileSpreadPct: 0.06,
    sampleScale: 1.1,
    knownIssues: [
      {
        titulo: 'Correa húmeda de motor 1.2 Turbo Ecotec',
        detalle: 'Exigir comprobantes de aceite Dexos1 Gen 3 desde los primeros kilómetros.',
        gravedad: 'critica'
      },
      {
        titulo: 'Sellos de lona marítima y platón Multi-Flex',
        detalle: 'Verificar estanqueidad de empaques de compuerta y drenajes del platón.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-FOR-RNG-XLT': {
    streetMultiplier: 1.0,
    quartileSpreadPct: 0.06,
    sampleScale: 1.2,
    knownIssues: [
      {
        titulo: 'Sistema AdBlue (Urea) y DPF en motor 2.0 Bi-Turbo',
        detalle: 'Evitar alertas de nivel bajo de AdBlue o uso de urea no certificada ISO 22241 que cristaliza el inyector.',
        gravedad: 'critica'
      },
      {
        titulo: 'Correa húmeda de distribución en 2.0 EcoBlue',
        detalle: 'Cumplir estrictamente con aceite Ford WSS-M2C950-A cada 10.000 km.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-NIS-FRO-PRO': {
    streetMultiplier: 1.02,
    quartileSpreadPct: 0.055,
    sampleScale: 1.25,
    knownIssues: [
      {
        titulo: 'Regeneración DPF y sensor diferencial de escape',
        detalle: 'Revisar historial de mantenimiento en flotas mineras/petroleras y verificar horas de ralentí.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Bujes de brazo tensor trasero y dirección hidráulica',
        detalle: 'Comprobar fugas en cremallera de dirección tras uso fuerte en trocha.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-TOY-HLX-DSL': {
    streetMultiplier: 1.07,
    quartileSpreadPct: 0.05,
    sampleScale: 1.5,
    knownIssues: [
      {
        titulo: 'Inyectores 2.8 D-4D y filtro DPF en uso severo',
        detalle: 'Inspeccionar valores de corrección de inyectores con escáner Techstream y descartar anulación ilegal de DPF.',
        gravedad: 'critica'
      },
      {
        titulo: 'Uso intensivo en finca, minería o alquiler corporativo',
        detalle: 'Revisar chasis por corrosión o soldaduras, crucetas de cardán y desgaste real de tapicería.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-MIT-L200-DKR': {
    streetMultiplier: 1.01,
    quartileSpreadPct: 0.06,
    sampleScale: 1.05,
    knownIssues: [
      {
        titulo: 'Válvula EGR y colector de admisión en diésel 2.4L',
        detalle: 'Limpiar EGR cada 60.000 km para prevenir pérdida de potencia o humo negro.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Ballestas traseras y retenedores de palier',
        detalle: 'Verificar si trabajó con peso excesivo en la tolva.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-CHV-COL-HC': {
    streetMultiplier: 0.99,
    quartileSpreadPct: 0.065,
    sampleScale: 1.0,
    knownIssues: [
      {
        titulo: 'Mantenimiento de correa de distribución y DPF 2.8 Duramax',
        detalle: 'Confirmar reemplazo preventivo de correa según kilometraje y regeneraciones completas de DPF.',
        gravedad: 'critica'
      },
      {
        titulo: 'Consumo elevado en tráfico urbano',
        detalle: 'El motor 2.8L prioriza torque pesado sobre economía urbana.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-ISU-DMX-4X4': {
    streetMultiplier: 1.02,
    quartileSpreadPct: 0.06,
    sampleScale: 1.1,
    knownIssues: [
      {
        titulo: 'Historial de trabajo pesado en flotas',
        detalle: 'Examinar chasis, embrague, soporte central de cardán y compresión por uso corporativo intenso.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Sistema de inyección diésel 3.0L y EGR',
        detalle: 'Usar filtros originales Isuzu/ACDelco para evitar paso de agua a bomba de alta presión.',
        gravedad: 'moderada'
      }
    ]
  },

  // === PREMIUM / LUJO ===
  'FAS-BMW-330-MSM': {
    streetMultiplier: 0.93,
    quartileSpreadPct: 0.08,
    sampleScale: 0.95,
    knownIssues: [
      {
        titulo: 'Fugas en carcasa de filtro de aceite y bomba de agua (B48)',
        detalle: 'Alrededor de los 60.000-80.000 km las piezas plásticas de enfriamiento pueden fugarse; reparación costosa en taller.',
        gravedad: 'critica'
      },
      {
        titulo: 'Llantas Run-Flat vulnerables a huecos urbanos',
        detalle: 'Revisar rines por fisuras internas y desgaste de soportes hidráulicos de motor.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-BMW-X1-SDR': {
    streetMultiplier: 0.95,
    quartileSpreadPct: 0.075,
    sampleScale: 1.0,
    knownIssues: [
      {
        titulo: 'Soporte superior derecho del motor',
        detalle: 'Pieza de desgaste común en plataforma UKL cada 50.000 km que genera vibración al encender.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Caja doble embrague de 7 marchas en tráfico lento',
        detalle: 'Comprobar suavidad en arrancadas y cambios de aceite de transmisión según kilometraje.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-MER-C200-AMG': {
    streetMultiplier: 0.94,
    quartileSpreadPct: 0.08,
    sampleScale: 0.9,
    knownIssues: [
      {
        titulo: 'Sistema Mild-Hybrid 48V ISG y batería auxiliar',
        detalle: 'Exigir escaneo oficial XENTRY; fallos en el alternador-arrancador de 48V tienen alto costo fuera de garantía.',
        gravedad: 'critica'
      },
      {
        titulo: 'Desgaste de rines AMG y suspensión deportiva baja',
        detalle: 'Revisar cárter y protector inferior por golpes en resaltos altos.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-MER-GLA-200': {
    streetMultiplier: 0.95,
    quartileSpreadPct: 0.075,
    sampleScale: 0.95,
    knownIssues: [
      {
        titulo: 'Termostato y sensores de refrigeración en motor 1.3T M282',
        detalle: 'Verificar escáner sin códigos de temperatura ni testigo Check Engine histórico.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Desgaste de discos y pastillas en caja 7G-DCT',
        detalle: 'Comprobar cambios suaves y servicio de aceite de transmisión cada 50.000 km.',
        gravedad: 'leve'
      }
    ]
  },
  'FAS-AUD-Q3-SPL': {
    streetMultiplier: 0.94,
    quartileSpreadPct: 0.075,
    sampleScale: 0.95,
    knownIssues: [
      {
        titulo: 'Mantenimiento estricto de caja S-Tronic (DSG)',
        detalle: 'Exigir cambio de aceite de transmisión cada 60.000 km; retrasos dañan la unidad mecatrónica.',
        gravedad: 'critica'
      },
      {
        titulo: 'Bomba de agua en motor 1.4 TFSI',
        detalle: 'Inspeccionar nivel de refrigerante y posibles residuos secos en el bloque.',
        gravedad: 'moderada'
      }
    ]
  },
  'FAS-VOL-XC60-T8': {
    streetMultiplier: 0.92,
    quartileSpreadPct: 0.085,
    sampleScale: 0.8,
    knownIssues: [
      {
        titulo: 'Complejidad del eje trasero eléctrico ERAD (PHEV)',
        detalle: 'Probar tracción eléctrica pura y modo híbrido; reparaciones del módulo ERAD fuera de garantía son costosas.',
        gravedad: 'critica'
      },
      {
        titulo: 'Peso elevado exige frenos y llantas en óptimo estado',
        detalle: 'Revisar espesor de discos y salud de suspensión neumática si aplica.',
        gravedad: 'moderada'
      }
    ]
  }
};

function roundTo100k(value: number): number {
  return Math.max(1000000, Math.round(value / 100000) * 100000);
}

function defaultStreetMultiplier(v: OfficialSicFasecoldaVehicle): number {
  if (v.brand === 'Toyota') return 1.05;
  if (v.category === 'Premium') return 0.94;
  if (v.fuelType === 'electrico') return 0.95;
  if (v.marketLiquidityScore === 'Alta' && (v.commercialRank ?? 20) <= 6) return 1.02;
  if (v.marketLiquidityScore === 'Media') return 0.97;
  if (v.marketLiquidityScore === 'Baja') return 0.93;
  return 0.99;
}

function defaultTypicalAnnualKm(v: OfficialSicFasecoldaVehicle): number {
  if (v.category === 'Utilitario') return 21000;
  if (v.category === 'Camioneta Pick-Up' && v.fuelType === 'diesel') return 18500;
  if (v.fuelType === 'electrico') return 12500;
  if (v.category === 'Premium') return 12000;
  if (v.category === 'SUV Mediana') return 14500;
  return 13800;
}

function defaultSampleBase(v: OfficialSicFasecoldaVehicle): number {
  const liquidityBase =
    v.marketLiquidityScore === 'Alta' ? 56 : v.marketLiquidityScore === 'Media' ? 32 : 16;
  const rankFactor = v.commercialRank ? Math.max(0.7, 1.45 - v.commercialRank * 0.022) : 1.0;
  return Math.max(12, Math.round(liquidityBase * rankFactor));
}

function buildFallbackIssues(v: OfficialSicFasecoldaVehicle): KnownVehicleIssue[] {
  if (v.fuelType === 'electrico') {
    return [
      {
        titulo: 'Diagnóstico de salud de batería (SOH)',
        detalle: 'Verificar certificado de degradación de celdas y ausencia de golpes en la bandeja inferior.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Tiempos de repuestos de carrocería y llantas',
        detalle: 'Confirmar disponibilidad local de piezas estéticas y desgaste uniforme de neumáticos.',
        gravedad: 'leve'
      }
    ];
  }
  if (v.fuelType === 'diesel') {
    return [
      {
        titulo: 'Filtro de partículas DPF e inyectores diésel',
        detalle: 'Exigir escaneo de saturación DPF y corrección de inyectores por calidad regional de ACPM.',
        gravedad: 'critica'
      },
      {
        titulo: 'Tren de rodaje y uso comercial previo',
        detalle: 'Inspeccionar chasis, suspensión y bujes por posible trabajo pesado o trocha.',
        gravedad: 'moderada'
      }
    ];
  }
  if (v.transmission === 'cvt') {
    return [
      {
        titulo: 'Mantenimiento preventivo de transmisión CVT',
        detalle: 'Confirmar historial de cambio de fluido CVT cada 45.000-50.000 km para evitar recalentamientos.',
        gravedad: 'moderada'
      },
      {
        titulo: 'Desgaste de suspensión en vías urbanas',
        detalle: 'Revisar amortiguadores, rótulas y terminales de dirección en elevador.',
        gravedad: 'leve'
      }
    ];
  }
  return [
    {
      titulo: 'Revisión de sincronización, refrigeración y soportes',
      detalle: 'Verificar historial de mantenimientos preventivos, fugas de refrigerante y estado de embrague/caja.',
      gravedad: 'moderada'
    },
    {
      titulo: 'Inspección de tren delantero y llantas',
      detalle: 'Comprobar bujes de tijera, alineación y vida útil restante de frenos.',
      gravedad: 'leve'
    }
  ];
}

/**
 * Construye determinísticamente el registro enriquecido de mercado usado (2021-2025),
 * garantía, fortalezas y fallas conocidas para cada vehículo del catálogo.
 */
export function buildMarketRecordForVehicle(v: OfficialSicFasecoldaVehicle): {
  warrantySummary: string;
  strengths: string[];
  knownIssues: KnownVehicleIssue[];
  marketSnapshot: MarketSnapshot;
} {
  const profile = MARKET_BENCHMARKS_BY_CODE[v.code];
  const streetMultiplier = profile?.streetMultiplier ?? defaultStreetMultiplier(v);
  const quartileSpread = profile?.quartileSpreadPct ?? (v.marketLiquidityScore === 'Alta' ? 0.06 : 0.075);
  const tailSpread = Math.min(0.11, quartileSpread * 1.35);
  const annualKm = defaultTypicalAnnualKm(v);
  const baseSamples = Math.round(defaultSampleBase(v) * (profile?.sampleScale ?? 1));

  // Edad relativa al año de referencia 2026:
  // 2025 -> ~1 año (retención intermedia entre 100% y año 1, o año 1 ajustado)
  // 2024 -> año 2, 2023 -> año 3, 2022 -> año 4, 2021 -> año 5
  // Mapeo consistente con referencia 2025/2026: 2025=idx0 seminuevo, 2024=idx0..1, 2023=idx2, 2022=idx3, 2021=idx4
  const retentionForYear = (year: number): number => {
    const r = v.historicalRetentionPct;
    switch (year) {
      case 2025:
        return Math.min(96.5, Number(((100 + r[0]) / 2).toFixed(1)));
      case 2024:
        return r[0];
      case 2023:
        return r[1];
      case 2022:
        return r[2];
      case 2021:
      default:
        return r[3];
    }
  };

  const ageFactorForYear = (year: number): number => {
    switch (year) {
      case 2025:
        return 0.7;
      case 2024:
        return 1.6;
      case 2023:
        return 2.7;
      case 2022:
        return 3.8;
      case 2021:
      default:
        return 4.9;
    }
  };

  const volumeShapeForYear = (year: number): number => {
    switch (year) {
      case 2025:
        return 0.65;
      case 2024:
        return 1.05;
      case 2023:
        return 1.2;
      case 2022:
        return 1.1;
      case 2021:
      default:
        return 0.9;
    }
  };

  const yearBenchmarks: YearMarketBenchmark[] = REFERENCE_YEARS.map((year) => {
    const retPct = retentionForYear(year);
    // Ligero ajuste por antigüedad en el premio/descuento callejero
    const yearAgeShift = (2025 - year) * 0.004;
    const rawMedian = v.referencePriceNew * (retPct / 100) * (streetMultiplier - yearAgeShift);
    const median = roundTo100k(rawMedian);
    const p25 = Math.min(median, roundTo100k(median * (1 - quartileSpread)));
    const p75 = Math.max(median, roundTo100k(median * (1 + quartileSpread)));
    const min = Math.min(p25, roundTo100k(p25 * (1 - tailSpread)));
    const max = Math.max(p75, roundTo100k(p75 * (1 + tailSpread)));

    const typicalKm = Math.max(5000, Math.round((annualKm * ageFactorForYear(year)) / 500) * 500);
    const sampleCount = Math.max(8, Math.round(baseSamples * volumeShapeForYear(year)));

    return {
      year,
      min,
      p25,
      median,
      p75,
      max,
      typicalKm,
      sampleCount
    };
  });

  const oldest = yearBenchmarks[0].median;
  const newest = yearBenchmarks[yearBenchmarks.length - 1].median;
  const observedDecayCagr =
    oldest > 0 && newest > oldest
      ? Number(((1 - Math.pow(oldest / newest, 1 / 4)) * 100).toFixed(1))
      : v.typicalAnnualDecayPct;

  const avgSaleDays =
    profile?.avgSaleDays ??
    v.resaleDaysAverage ??
    (v.marketLiquidityScore === 'Alta' ? 18 : v.marketLiquidityScore === 'Media' ? 28 : 42);

  const warrantySummary =
    v.warrantySummary ??
    profile?.warrantySummary ??
    BRAND_WARRANTY_DEFAULTS[v.brand] ??
    '3 años o 100.000 km de garantía estándar en Colombia';

  const strengths =
    v.strengths && v.strengths.length > 0
      ? v.strengths
      : profile?.strengths && profile.strengths.length > 0
        ? profile.strengths
        : v.pros && v.pros.length > 0
          ? [...v.pros]
          : [
              `Liquidez comercial ${v.marketLiquidityScore.toLowerCase()} en el mercado colombiano`,
              `Confiabilidad mecánica calificada en ${v.reliabilityScore}/10`
            ];

  const knownIssues =
    v.knownIssues && v.knownIssues.length > 0
      ? v.knownIssues
      : profile?.knownIssues && profile.knownIssues.length > 0
        ? profile.knownIssues
        : buildFallbackIssues(v);

  return {
    warrantySummary,
    strengths,
    knownIssues,
    marketSnapshot: {
      observedMarketDecayPct: observedDecayCagr,
      avgSaleDays,
      yearBenchmarks
    }
  };
}
