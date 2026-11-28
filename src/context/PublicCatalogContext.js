import { createContext, useContext } from "react";
export const PublicCatalogContext = createContext(null);
export const usePublicCatalog = () => useContext(PublicCatalogContext);
