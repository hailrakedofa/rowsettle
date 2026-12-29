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
