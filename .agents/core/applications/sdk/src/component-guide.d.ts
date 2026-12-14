import type {CatalogGroup, CatalogItem, ComponentDocumentationContract} from './component-catalog.js';

export function guideChapters(standard: string): {selector: string; name: string; body: string}[];
export function groupRules(standard: string): Map<string, string>;
export function itemLines(item: CatalogItem, contract?: ComponentDocumentationContract): string[];
export function guideSection(standard: string, groups: readonly CatalogGroup[], contracts: readonly ComponentDocumentationContract[], selector?: string): string | null;
