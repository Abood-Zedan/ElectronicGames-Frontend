// Read-only public API smoke check. No mutations, seeding, authentication or retries.
import { loadEnv } from 'vite';
import { createApiClient } from '../src/api/apiClient.js';
import { createProductService } from '../src/services/productService.js';
import { createCategoryService } from '../src/services/categoryService.js';
import { createBrandService } from '../src/services/brandService.js';
import { createBannerService } from '../src/services/bannerService.js';
import { createTrendingOfferService } from '../src/services/trendingOfferService.js';
import { createBundleService } from '../src/services/bundleService.js';
const baseUrl=loadEnv('development',process.cwd(),'VITE_').VITE_API_BASE_URL;
const client=createApiClient({baseUrl,timeoutMs:20000}), options={assetBaseUrl:baseUrl};
const products=createProductService(client,options), categories=createCategoryService(client,options), brands=createBrandService(client,options), bundles=createBundleService(client,options);
const checks=[['Products',()=>products.getProducts()],['Categories',()=>categories.getCategories()],['Brands',()=>brands.getBrands()],['Banners',()=>createBannerService(client,options).getBanners()],['Trending offers',()=>createTrendingOfferService(client,options).getOffers()],['Home bundles',()=>bundles.getHomeBundles()],['Bundle listing',()=>bundles.getBundles()]];
console.log('Read-only smoke check',new Date().toISOString(),baseUrl);
for(const [name,run] of checks){try{const data=await run();const items=Array.isArray(data)?data:data.items;console.log(name+': OK, '+items.length+' records');if(items.length && name==='Products') console.log('Product details: '+(await products.getProduct(items[0].id)).id);if(items.length && name==='Categories') console.log('Category details: '+(await categories.getCategory(items[0].id)).id);if(items.length && name==='Brands'){console.log('Brand details: '+(await brands.getBrand(items[0].id)).id);console.log('Brand products: '+(await brands.getBrandProducts(items[0].id)).items.length);}if(items.length && name==='Home bundles') console.log('Bundle details: '+(await bundles.getBundle(items[0].id)).id);}catch(error){console.log(name+': FAILED '+error.kind+' '+error.status+' '+error.code);process.exitCode=1;}}
