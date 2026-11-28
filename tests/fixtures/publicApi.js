// Test-only transport fixtures. Never imported by the application or sent to Azure.
import { products, brands, categories, promotions } from '../../src/mocks/catalog.js';
import { bundles } from '../../src/mocks/bundles.js';
import { createApiClient } from '../../src/api/apiClient.js';
import { createProductService } from '../../src/services/productService.js';
import { createCategoryService } from '../../src/services/categoryService.js';
import { createBrandService } from '../../src/services/brandService.js';
import { createBannerService } from '../../src/services/bannerService.js';
import { createTrendingOfferService } from '../../src/services/trendingOfferService.js';
import { createBundleService } from '../../src/services/bundleService.js';
export const productIds = Object.fromEntries(products.map((p,i) => [p.id,i+1]));
const media = (prefix, id) => `https://fixturestorage.blob.core.windows.net/storefront-media/${prefix}/${id}.png`;
export const brandDtos = brands.map((name,i) => ({id:i+1,name,logoUrl:media('brands',i+1),isActive:true,categoryIds:[1],categories:[{id:1,name:categories[0]}]}));
export const productDtos = products.map((p,i) => ({id:i+1,name:p.name,description:p.detail,brandId:brands.indexOf(p.brand)+1,price:p.originalPrice,discount:(1-p.price/p.originalPrice)*100,quantity:p.stockQuantity,condition:1,mainImageUrl:media('products',i+1),subImagesUrl:[]}));
export const categoryDtos = categories.map((name,i) => ({id:i+1,name,iconUrl:null}));
export const bannerDtos = promotions.map((p,i) => ({id:i+1,title:p.title.join(' '),subtitle:p.description,buttonText:p.cta,buttonLink:'/shop?brand='+(brands.indexOf(p.brand)+1),imageUrl:media('banners',i+1),mobileImageUrl:null,contentPosition:'Left',displayOrder:i,isActive:true}));
export const bundleDtos = bundles.map((b,i) => {
 const total=b.components.reduce((sum,c)=>sum+products.find(p=>p.id===c.productId).price*c.quantity,0);
 const stock=Math.min(...b.components.map(c=>Math.floor(products.find(p=>p.id===c.productId).stockQuantity/c.quantity)));
 return {id:101+i,name:b.name,description:b.description,price:b.price,individualTotal:total,savings:Math.max(0,total-b.price),categoryId:1,categoryName:categories[0],imageUrl:null,subImages:[],version:7,availability:stock>0?'Available':'ComingSoon',canAddToCart:stock>0,availableQuantity:stock,isActive:true,showOnHome:true,displayOrder:i,
 items:b.components.map(c=>({productId:productIds[c.productId],productName:products.find(p=>p.id===c.productId).name,imageUrl:media('products',productIds[c.productId]),quantity:c.quantity,isDeleted:false}))};
});
export function fixtureServices({respond}={}) {
 const calls=[];
 const client=createApiClient({baseUrl:'https://fixture.example.test',adapter:async config=>{
   const url=new URL(config.url), path=url.pathname;
   calls.push(config);
   const custom=await respond?.(config);
   let data;
   if(custom) return {config,status:custom.status,statusText:'',headers:{'Content-Type':'application/json'},data:JSON.stringify(custom.body)};
   if(path.endsWith('/Products/GetAll')) data=productDtos;
   else if(path.includes('/Products/GetById/')) data=productDtos.find(p=>p.id===Number(path.split('/').at(-1)));
   else if(path.endsWith('/Categories/GetAll')) data=categoryDtos;
   else if(path.includes('/Categories/GetById/')) data=categoryDtos.find(p=>p.id===Number(path.split('/').at(-1)));
   else if(path.endsWith('/Brands/GetAll')) data=brandDtos;
   else if(path.includes('/Brands/GetById/')) data=brandDtos.find(p=>p.id===Number(path.split('/').at(-1)));
   else if(path.includes('/Brands/GetProducts/')) {const items=productDtos.filter(p=>p.brandId===Number(path.split('/').at(-1)));data={items,page:Number(url.searchParams.get('page')),pageSize:20,totalCount:items.length};}
   else if(path.endsWith('/Banners/Active')) data=bannerDtos;
   else if(path.endsWith('/TrendingOffers/Active')) data=products.flatMap((p,i)=>p.offer?[{product:productDtos[i]}]:[]).map((offer,i)=>({...offer,displayOrder:i+1}));
   else if(path.endsWith('/Bundles/Home')) data=bundleDtos;
   else if(path.endsWith('/Bundles/GetAll')) data={items:bundleDtos,page:Number(url.searchParams.get('PageNumber')),pageSize:12,totalCount:bundleDtos.length};
   else if(path.includes('/Bundles/GetById/')) data=bundleDtos.find(p=>p.id===Number(path.split('/').at(-1)));
   else throw Error('Unexpected fixture route: '+path);
   return {config,status:data===undefined?404:200,statusText:'',headers:{'Content-Type':'application/json'},data:JSON.stringify(data===undefined?{success:false,errorCode:'NOT_FOUND'}:{success:true,statusCode:200,data})};
 }});
 const options={assetBaseUrl:'https://fixture.example.test'};
 return {calls,services:{productService:createProductService(client,options),categoryService:createCategoryService(client,options),brandService:createBrandService(client,options),bannerService:createBannerService(client,options),trendingOfferService:createTrendingOfferService(client,options),bundleService:createBundleService(client,options)}};
}
