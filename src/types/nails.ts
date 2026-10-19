/** Признаки маникюра для поиска по фото */
export type NailLength = 'short' | 'medium' | 'long' | 'xlong';
export type NailShape = 'almond' | 'square' | 'stiletto' | 'ballerina';
export type NailTechnique = 'gel' | 'extension' | 'acrylic' | 'french';
export type NailDesign = 'solid' | 'rhinestones' | '3d' | 'art' | 'extreme';
export type NailTag = NailLength | NailShape | NailTechnique | NailDesign;
export type NailTagGroup = 'length' | 'shape' | 'technique' | 'design';

/** Как выглядит работа в портфолио — для иллюстрации и сравнения с запросом */
export interface NailLook {
  length: NailLength;
  shape: NailShape;
  technique: NailTechnique[];
  design: NailDesign[];
  /** основной цвет и акцент */
  colors: [string, string];
}
