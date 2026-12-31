globalThis.RowsettleSample = {
  left: 'SKU,Depot,Description,On hand\r\nA-104,Bristol,Shipping tape,42\r\nA-109,Bristol,Parcel labels,180\r\nB-201,Leeds,"Mailers, size M",24\r\nB-208,Leeds,Card sleeves,16\r\nB-212,Leeds,Shipping tubes,8\r\nC-318,York,Recycled boxes,36\r\nC-330,York,Document wallets,12\r\n',
  right: 'Item;Warehouse;Label;Available\r\nA-104;Bristol;Shipping tape;39\r\nA-109;Bristol;Parcel labels;180.0\r\nB-201;Leeds;Mailers, size M;24\r\nB-208;Leeds;Card sleeves;12\r\nC-318;York;Recycled boxes;36\r\nC-330;York;Document wallets (A4);12\r\nC-339;York;Packing paper;50\r\n',
  recipe: {version:1,fields:[
    {name:'SKU',left:'SKU',right:'Item',key:true,mode:'exact'},
    {name:'Depot',left:'Depot',right:'Warehouse',key:true,mode:'trim'},
    {name:'Description',left:'Description',right:'Label',key:false,mode:'exact'},
    {name:'On hand',left:'On hand',right:'Available',key:false,mode:'decimal'}
  ]}
};
globalThis.RowsettleFieldSample = {
  left: 'SKU,Depot,Catalog price,Units,Item name\r\nR-017,Leeds,9.90,42,Cable reel\r\nR-018,York,5.00,18,Labels\r\nR-019,Leeds,12.50,8,Tool case\r\n',
  right: 'Item,Warehouse,Price,On hand,Item name\r\nR-018,York,5,18,Labels\r\nr-017,Leeds,11.25,0039.00,CABLE REEL\r\nR-019,Leeds,12.50,6,Tool case\r\nR-020,York,2.00,9,Tape\r\n',
  recipe: {version:1,fields:[
    {name:'SKU',left:'SKU',right:'Item',key:true,mode:'fold'},
    {name:'Depot',left:'Depot',right:'Warehouse',key:true,mode:'exact'},
    {name:'Price',left:'Catalog price',right:'Price',key:false,mode:'decimal'},
    {name:'Units',left:'Units',right:'On hand',key:false,mode:'decimal',output:'normalized'},
    {name:'Item name',left:'Item name',right:'Item name',key:false,mode:'fold'}
  ]}
};
