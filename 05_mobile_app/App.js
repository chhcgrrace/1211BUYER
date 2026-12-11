import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,Button,FlatList,Image,Platform,Pressable,SafeAreaView,ScrollView,StatusBar,StyleSheet,Text,TextInput,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';

const DEFAULT_API='http://100.63.255.53/api.php';
const TOKEN_KEY='@whitegoose/token';
const USER_KEY='@whitegoose/user';
let API=DEFAULT_API,token=null;

function formatTaipeiTime(value){
  if(!value)return '—';
  let text=String(value).trim();
  if(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(text))text=text.replace(' ','T')+'+08:00';
  const date=new Date(text);
  if(Number.isNaN(date.getTime()))return text;
  return date.toLocaleString('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
}

async function api(path,options={}){
  const headers={};
  if(!(options.body instanceof FormData))headers['Content-Type']='application/json';
  if(token){
    headers.Authorization='Bearer '+token;
    headers['X-Auth-Token']=token;
  }
  let body=options.body;
  if(body&&typeof body==='object'&&! (body instanceof FormData))body=JSON.stringify(body);
  const r=await fetch(API+path,{...options,headers:{...headers,...options.headers},body});
  const text=await r.text();
  let data;
  try{data=text?JSON.parse(text):{};}catch{throw new Error(`伺服器回傳非 JSON（HTTP ${r.status}）`);}
  if(!r.ok)throw new Error(data.message||'請求失敗');
  return data;
}

function Header({title,onBack,actionTitle,onAction,actionDisabled=false}){
  return <View style={s.toolbar}><Button title="返回" onPress={onBack}/><Text style={s.title}>{title}</Text>{actionTitle?<Button title={actionTitle} onPress={onAction} disabled={actionDisabled}/>:null}</View>;
}

function Login({onLogin}){
  const [email,setEmail]=useState(''),[password,setPassword]=useState('');
  const [username,setUsername]=useState(''),[confirmation,setConfirmation]=useState('');
  const [busy,setBusy]=useState(false),[register,setRegister]=useState(false);
  const submit=async()=>{
    setBusy(true);
    try{
      if(register){
        if(password!==confirmation)throw new Error('兩次輸入的密碼不一致');
        await api('/users',{method:'POST',body:{username,email,password,password_confirmation:confirmation}});
        setRegister(false);setPassword('');setConfirmation('');
        Alert.alert('註冊成功','請使用新帳號登入');
        return;
      }
      const d=await api('/users?action=login',{method:'POST',body:{email,password}});
      token=d.token;
      await AsyncStorage.multiSet([[TOKEN_KEY,d.token],[USER_KEY,JSON.stringify(d.user)]]);
      onLogin(d.user);
    }catch(e){Alert.alert(register?'註冊失敗':'登入失敗',e.message);}
    finally{setBusy(false);}
  };
  return <SafeAreaView style={s.center}>
    <Text style={s.brand}>白鵝(buyer)</Text><Text style={s.sub}>動漫周邊交易平台</Text>
    {register?<TextInput style={s.input} value={username} onChangeText={setUsername} placeholder="使用者名稱" maxLength={50}/>:null}
    <TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Email"/>
    <TextInput style={s.input} value={password} onChangeText={setPassword} secureTextEntry placeholder={register?'設定密碼（至少 6 個字元）':'密碼'}/>
    {register?<TextInput style={s.input} value={confirmation} onChangeText={setConfirmation} secureTextEntry placeholder="再次輸入密碼"/>:null}
    {busy?<ActivityIndicator/>:<><Button title={register?'建立帳號':'登入'} onPress={submit}/><Pressable style={s.linkButton} onPress={()=>setRegister(v=>!v)}><Text style={s.linkText}>{register?'已有帳號？返回登入':'還沒有帳號？立即註冊'}</Text></Pressable></>}
  </SafeAreaView>;
}

function ProductDetail({product,onBack,onAdded}){
  const add=async()=>{try{await api('/cart',{method:'POST',body:{product_id:product.product_id,quantity:1}});Alert.alert('購物車','已加入');onAdded?.();}catch(e){Alert.alert('加入失敗',e.message)}};
  const base=API.replace(/\/api\.php$/,'');
  return <SafeAreaView style={s.flex}><Header title="商品詳情" onBack={onBack}/><ScrollView contentContainerStyle={s.content}>
    {product.image_path?<Image source={{uri:base+'/'+String(product.image_path).replace(/^\/+/,'')}} style={s.productImage} resizeMode="cover"/>:<View style={s.imagePlaceholder}><Text style={s.muted}>無商品圖片</Text></View>}
    <Text style={s.detailTitle}>{product.title}</Text><Text style={s.muted}>{product.series_name||''}{product.character_name?' / '+product.character_name:''}</Text>
    {product.description?<Text style={s.description}>{product.description}</Text>:null}<Text>賣家：{product.seller_name}</Text><Text>賣家庫存：{product.stock_quantity} 件</Text>
    {product.required_products?<View style={s.bundleNotice}><Text style={s.bundleTitle}>綁物商品</Text><Text>結帳時必須同時購買：{product.required_products}</Text></View>:null}
    <Text style={s.price}>NT$ {product.price}</Text><Button title={Number(product.stock_quantity)>0?'加入購物車':'已售完'} disabled={Number(product.stock_quantity)<1} onPress={add}/>
    <View style={s.reviewSection}><Text style={s.cardTitle}>買家評價</Text>{product.review_count?<><Text style={s.reviewAverage}>平均星等：{product.review_average} / 5（{product.review_count} 則）</Text>{(product.reviews||[]).map(review=><View key={String(review.review_id)} style={s.reviewCard}><Text>{review.username} · {'★'.repeat(Number(review.rating))}{'☆'.repeat(5-Number(review.rating))}</Text>{review.comment?<Text>{review.comment}</Text>:null}</View>)}</>:<Text style={s.muted}>目前還沒有評價</Text>}</View>
  </ScrollView></SafeAreaView>;
}

function Products({onCart,onChat,onSupport,onWishes,onSellerCenter,onPurchaseHistory,onLogout}){
  const [items,setItems]=useState([]),[offset,setOffset]=useState(0),[loading,setLoading]=useState(false),[done,setDone]=useState(false),[detail,setDetail]=useState(null);
  const load=useCallback(async(reset=false)=>{
    if(loading||done&&!reset)return;
    setLoading(true);
    try{const at=reset?0:offset;const d=await api(`/products?limit=20&offset=${at}`);const list=Array.isArray(d)?d:[];setItems(reset?list:[...items,...list]);setOffset(at+list.length);if(list.length<20)setDone(true);}catch(e){Alert.alert('載入失敗',e.message);}finally{setLoading(false);}
  },[loading,done,offset,items]);
  useEffect(()=>{load(true)},[]);
  const refresh=()=>{setDone(false);load(true)};
  const open=async item=>{try{const d=await api(`/products/${item.product_id}`);setDetail(d);}catch(e){Alert.alert('商品詳情載入失敗',e.message)}};
  if(detail)return <ProductDetail product={detail} onBack={()=>setDetail(null)} onAdded={refresh}/>;
  return <SafeAreaView style={s.flex}>
    <View style={s.toolbar}><Text style={s.title}>瀏覽商品</Text><Button title="購物車" onPress={onCart}/><Button title="登出" onPress={onLogout}/></View>
    <View style={s.navRow}><Button title="賣家中心" onPress={onSellerCenter}/><Button title="許願池" onPress={onWishes}/><Button title="聊天" onPress={onChat}/><Button title="客服" onPress={onSupport}/></View>
    <View style={s.navRow}><Button title="購買紀錄" onPress={onPurchaseHistory}/></View>
    <FlatList data={items} keyExtractor={p=>String(p.product_id)} refreshing={loading} onRefresh={refresh} onEndReached={()=>load(false)} onEndReachedThreshold={0.5} contentContainerStyle={s.content}
      renderItem={({item})=><Pressable style={s.card} onPress={()=>open(item)}><Text style={s.cardTitle}>{item.title}</Text><Text>{item.series_name||''}{item.character_name?' / '+item.character_name:''}</Text><Text>賣家：{item.seller_name}</Text>{item.required_products?<View style={s.bundleNotice}><Text style={s.bundleTitle}>綁物商品</Text><Text>結帳時必須同時購買：{item.required_products}</Text></View>:null}<Text style={s.price}>NT$ {item.price}</Text><Text>賣家庫存：{item.stock_quantity} 件</Text></Pressable>}
      ListFooterComponent={loading?<ActivityIndicator/>:null} ListEmptyComponent={<Text style={s.empty}>目前沒有商品</Text>}/>
  </SafeAreaView>;
}

function Inventory({onBack,onOrders,initialListing=false}) {
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(false),[listing,setListing]=useState(initialListing);
  const [editId,setEditId]=useState(null);
  const [title,setTitle]=useState(''),[description,setDescription]=useState(''),[price,setPrice]=useState(''),[quantity,setQuantity]=useState('1'),[series,setSeries]=useState([]),[characters,setCharacters]=useState([]),[seriesId,setSeriesId]=useState(''),[characterId,setCharacterId]=useState(''),[image,setImage]=useState(null),[submitting,setSubmitting]=useState(false);
  const load=useCallback(async()=>{setLoading(true);try{const d=await api('/inventory');setRows(Array.isArray(d)?d:[]);}catch(e){Alert.alert('庫存載入失敗',e.message);}finally{setLoading(false);}},[]);
  useEffect(()=>{load();api('/series').then(setSeries).catch(()=>{});},[load]);
  const loadCharacters=async(id)=>{setSeriesId(id);setCharacterId('');if(!id){setCharacters([]);return;}try{setCharacters(await api(`/characters?series_id=${encodeURIComponent(id)}`));}catch(e){Alert.alert('角色載入失敗',e.message)}};
  const restore=async productId=>{try{await api(`/products/${productId}/restore`,{method:'PUT'});await load();}catch(e){Alert.alert('恢復上架失敗',e.message)}};
  const delist=productId=>Alert.alert('下架商品','自行下架後，其他買家將無法在商品頁查看或購買此商品，且商品會從其他買家的購物車中移除。確定要下架嗎？',[{text:'取消',style:'cancel'},{text:'下架',style:'destructive',onPress:async()=>{try{await api(`/products/${productId}`,{method:'PUT'});await load();}catch(e){Alert.alert('商品下架失敗',e.message)}}}]);
  const startEdit=async item=>{
    setEditId(item.product_id);
    setTitle(item.title||'');
    setDescription(item.description||'');
    setPrice(String(item.price||''));
    setQuantity(String(item.stock_quantity||'1'));
    setSeriesId(item.series_id?String(item.series_id):'');
    setCharacterId(item.character_id?String(item.character_id):'');
    if(item.series_id){
      try{
        const chars=await api(`/characters?series_id=${item.series_id}`);
        setCharacters(Array.isArray(chars)?chars:[]);
      }catch(e){setCharacters([]);}
    }else{
      setCharacters([]);
    }
    setImage(null);
    setListing(true);
  };
  const pickImage=async()=>{const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],quality:0.8});if(!result.canceled)setImage(result.assets[0]);};
  const submitListing=async()=>{
    if(!title.trim()||!price||Number(price)<=0)return Alert.alert('資料不完整','請輸入商品名稱與有效價格');
    setSubmitting(true);
    try{
      if(image){
        const mime=image.mimeType||'image/jpeg';
        const extension=mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg';
        const rawName=(image.fileName||'image.'+extension).replace(/[^a-zA-Z0-9._-]/g,'_');
        const name=/\.(jpg|jpeg|png|webp)$/i.test(rawName)?rawName:'image.'+extension;
        const uploadResult=await FileSystem.uploadAsync(
          API+(editId?`/products/${editId}`:'/products'),
          image.uri,
          {
            httpMethod:editId?'PUT':'POST',
            uploadType:FileSystem.FileSystemUploadType.MULTIPART,
            fieldName:'image',
            mimeType:mime,
            headers:{
              Authorization:'Bearer '+token,
              'X-Auth-Token':token
            },
            parameters:{
              title:title.trim(),
              description:description.trim(),
              price:String(price),
              stock_quantity:String(quantity),
              series_id:String(seriesId),
              character_id:String(characterId)
            }
          }
        );
        let data={};
        try{data=uploadResult.body?JSON.parse(uploadResult.body):{};}catch{}
        if(uploadResult.status<200||uploadResult.status>=300)throw new Error(data.message||`圖片上傳失敗（HTTP ${uploadResult.status}）`);
      }else{
        const form=new FormData();
        form.append('title',title.trim());form.append('description',description.trim());form.append('price',price);form.append('stock_quantity',quantity);form.append('series_id',seriesId);form.append('character_id',characterId);
        if(editId)await api(`/products/${editId}`,{method:'PUT',body:form});
        else await api('/products',{method:'POST',body:form});
      }
      setTitle('');setDescription('');setPrice('');setQuantity('1');setSeriesId('');setCharacterId('');setImage(null);setEditId(null);setListing(false);await load();Alert.alert(editId?'編輯成功':'上架成功',editId?'商品資料已更新':'商品已刊登');
    }catch(e){Alert.alert(editId?'商品編輯失敗':'商品上架失敗',e.message);}finally{setSubmitting(false);}
  };
  return <SafeAreaView style={s.flex}><Header title="我的庫存" onBack={onBack} actionTitle={listing?'收起表單':'商品上架'} onAction={()=>{if(listing&&editId)setEditId(null);setListing(v=>!v)}}/><View style={s.navRow}><Button title="重新整理" onPress={load}/><Button title="訂單管理" onPress={onOrders}/></View>
    {listing?<ScrollView style={s.listingForm} keyboardShouldPersistTaps="handled"><TextInput style={s.input} value={title} onChangeText={setTitle} placeholder="商品名稱"/><TextInput style={[s.input,s.textArea]} value={description} onChangeText={setDescription} placeholder="商品描述（選填）" multiline/><Text style={s.label}>作品（選填）</Text><View style={s.optionRow}>{[{series_id:'',series_name:'未指定作品'},...series].map(item=><Pressable key={String(item.series_id)} style={[s.optionChip,seriesId===String(item.series_id)&&s.optionChipActive]} onPress={()=>loadCharacters(String(item.series_id))}><Text>{item.series_name}</Text></Pressable>)}</View>
      {seriesId?<><Text style={s.label}>角色（選填）</Text><View style={s.optionRow}>{[{character_id:'',character_name:'未指定角色'},...characters].map(item=><Pressable key={String(item.character_id)} style={[s.optionChip,characterId===String(item.character_id)&&s.optionChipActive]} onPress={()=>setCharacterId(String(item.character_id))}><Text>{item.character_name}</Text></Pressable>)}</View></>:null}
      <Button title={image?'重新選擇圖片':'選擇商品圖片'} onPress={pickImage}/>{image?<Image source={{uri:image.uri}} style={s.selectedImage}/>:null}<TextInput style={s.input} value={price} onChangeText={setPrice} placeholder="價格（NT$）" keyboardType="decimal-pad"/><TextInput style={s.input} value={quantity} onChangeText={setQuantity} placeholder="庫存數量" keyboardType="number-pad"/><Button title={submitting?(editId?'儲存中…':'上架中…'):(editId?'儲存商品變更':'送出上架')} onPress={submitListing} disabled={submitting}/></ScrollView>:null}
    <FlatList data={rows} keyExtractor={item=>String(item.product_id)} refreshing={loading} onRefresh={load} contentContainerStyle={s.content} renderItem={({item})=><View style={s.card}><Text style={s.cardTitle}>{item.title}</Text><Text>{item.series_name||''}{item.character_name?' / '+item.character_name:''}</Text><Text>目前庫存：{Number(item.stock_quantity)} 件</Text><Text>上架時間：{formatTaipeiTime(item.created_at)}</Text><Text>狀態：{item.stock_status}{item.delisting_reason==='admin'?'（管理員強制下架）':item.delisting_reason==='seller'?'（自行下架）':''}</Text><View style={s.navRow}><Button title="編輯" onPress={()=>startEdit(item)}/>{item.stock_status==='販售中'?<Button title="下架" color="#b42318" onPress={()=>delist(item.product_id)}/>:null}{item.stock_status==='已下架'&&item.delisting_reason==='seller'&&item.stock_status_before_delisting==='販售中'&&Number(item.stock_quantity)>0?<Button title="恢復上架" onPress={()=>restore(item.product_id)}/>:null}</View>{item.stock_status==='已下架'&&item.delisting_reason==='admin'?<Text>管理員強制下架，無法自行恢復。</Text>:null}{item.review_count?<View style={s.reviewSection}><Text style={s.cardTitle}>買家評價（平均 {item.review_average} / 5）</Text>{item.reviews.map(review=><View key={String(review.review_id)} style={s.reviewCard}><Text>{review.reviewer_name} · {'★'.repeat(Number(review.rating))}{'☆'.repeat(5-Number(review.rating))}</Text>{review.comment?<Text>{review.comment}</Text>:null}</View>)}</View>:<Text style={s.muted}>目前還沒有買家評價</Text>}</View>}/>;
  </SafeAreaView>;
}

function Cart({onBack,onChanged}){
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(false),[updating,setUpdating]=useState(null);
  const [paymentMethod,setPaymentMethod]=useState('信用卡');
  const load=useCallback(async()=>{setLoading(true);try{const data=await api('/cart');setRows(Array.isArray(data)?data:[]);}catch(e){Alert.alert('購物車',e.message);}finally{setLoading(false)}},[]);
  useEffect(()=>{load()},[load]);
  const total=rows.reduce((sum,item)=>sum+Math.round(Number(item.price)*100)*Number(item.quantity),0)/100;
  const change=async(item,delta)=>{const quantity=Number(item.quantity)+delta;if(updating!==null||quantity<1||quantity>Number(item.stock_quantity))return;setUpdating(item.cart_id);try{await api('/cart',{method:'PUT',body:{cart_id:item.cart_id,quantity}});await load();}catch(e){Alert.alert('更新失敗',e.message)}finally{setUpdating(null)}};
  const remove=item=>Alert.alert('刪除購物車商品','確定要移除「'+item.title+'」嗎？',[{text:'取消',style:'cancel'},{text:'刪除',style:'destructive',onPress:async()=>{try{await api(`/cart?cart_id=${encodeURIComponent(item.cart_id)}`,{method:'DELETE'});await load();onChanged?.();}catch(e){Alert.alert('刪除失敗',e.message)}}}]);
  const checkout=async()=>{try{const d=await api('/orders',{method:'POST',body:{payment_method:paymentMethod}});await load();onChanged?.();Alert.alert('訂單建立成功','付款方式：'+paymentMethod+'，總額 NT$ '+d.total_amount);}catch(e){Alert.alert('結帳失敗',e.message)}};
  return <SafeAreaView style={s.flex}><Header title="購物車" onBack={onBack}/>{loading?<ActivityIndicator style={s.flex}/>:<FlatList data={rows} keyExtractor={r=>String(r.cart_id)} contentContainerStyle={s.content} renderItem={({item})=>{const quantity=Number(item.quantity),stock=Number(item.stock_quantity);return <View style={s.cartRow}><View style={{flex:1}}><Text style={s.cardTitle}>{item.title}</Text><Text>單價：NT$ {item.price}</Text><View style={s.quantityControls}><Pressable style={[s.quantityButton,quantity<=1&&s.disabled]} onPress={()=>change(item,-1)}><Text style={s.quantityButtonText}>-</Text></Pressable><Text style={s.quantityValue}>數量：{quantity}</Text><Pressable style={[s.quantityButton,quantity>=stock&&s.disabled]} onPress={()=>change(item,1)}><Text style={s.quantityButtonText}>+</Text></Pressable></View></View><Pressable style={s.removeButton} onPress={()=>remove(item)}><Text style={s.removeButtonText}>刪除</Text></Pressable></View>}} ListEmptyComponent={<Text style={s.empty}>購物車是空的</Text>}/>}<View style={s.cartFooter}><Text style={s.label}>付款方式</Text><View style={s.optionRow}>{['信用卡','LINE Pay','貨到付款'].map(method=><Pressable key={method} style={[s.optionChip,paymentMethod===method&&s.optionChipActive]} onPress={()=>setPaymentMethod(method)}><Text>{method}</Text></Pressable>)}</View><Text style={s.cartTotal}>總金額：NT$ {total.toLocaleString('zh-TW',{maximumFractionDigits:2})}</Text><Button title="結帳" onPress={checkout} disabled={loading||rows.length===0||updating!==null}/></View></SafeAreaView>;
}

function PurchaseHistory({onBack}){
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(false);
  const [ratings,setRatings]=useState({}),[comments,setComments]=useState({});
  const load=useCallback(async()=>{setLoading(true);try{setRows(await api('/orders'));}catch(e){Alert.alert('購買紀錄載入失敗',e.message)}finally{setLoading(false)}},[]);
  useEffect(()=>{load()},[load]);
  const submitReview=async(orderId,productId)=>{
    const key=orderId+'-'+productId;
    const rating=ratings[key];
    if(!rating)return Alert.alert('評價資料不完整','請選擇 1 至 5 星');
    try{
      const result=await api('/reviews',{method:'POST',body:{order_id:orderId,product_id:productId,rating,comment:comments[key]||''}});
      setRows(current=>current.map(order=>{
        if(Number(order.order_id)!==Number(orderId))return order;
        return {...order,items:(order.items||[]).map(item=>Number(item.product_id)===Number(productId)?{
          ...item,
          review_id:result.review_id||1,
          review_rating:rating,
          review_comment:comments[key]||''
        }:item)};
      }));
      Alert.alert('評價成功','您的評價已送出');
    }catch(e){Alert.alert('評價失敗',e.message);}
  };
  return <SafeAreaView style={s.flex}><Header title="購買紀錄" onBack={onBack} actionTitle="重新整理" onAction={load}/><FlatList refreshing={loading} onRefresh={load} data={rows} keyExtractor={o=>String(o.order_id)} contentContainerStyle={s.content} renderItem={({item})=><View style={s.card}><Text>下單時間：{formatTaipeiTime(item.created_at)}</Text><Text>訂單金額：NT$ {item.total_amount}</Text><Text>付款方式：{item.payment_method||'未記錄'}</Text><Text>付款狀態：{item.payment_status}</Text><Text>出貨狀態：{item.shipping_status}</Text>{item.items.map(i=>{const key=item.order_id+'-'+i.product_id;const reviewed=Number(i.review_id)>0;return <View key={String(i.order_item_id)} style={s.reviewItem}><Text>{i.title} × {i.quantity}（NT$ {i.price_at_purchase}，小計 NT$ {i.line_total}）</Text>{reviewed?<View style={s.reviewForm}><Text style={s.label}>已送出評價</Text><Text>{'★'.repeat(Number(i.review_rating))}{'☆'.repeat(5-Number(i.review_rating))}</Text>{i.review_comment?<Text>{i.review_comment}</Text>:null}</View>:item.shipping_status==='已出貨'?<View style={s.reviewForm}><Text style={s.label}>商品評價</Text><View style={s.optionRow}>{[1,2,3,4,5].map(star=><Pressable key={star} style={[s.optionChip,ratings[key]===star&&s.optionChipActive]} onPress={()=>setRatings(v=>({...v,[key]:star}))}><Text>{star} 星</Text></Pressable>)}</View><TextInput style={[s.input,s.textArea]} value={comments[key]||''} onChangeText={v=>setComments(x=>({...x,[key]:v}))} placeholder="文字評論（選填）" multiline/><Button title="送出評價" onPress={()=>submitReview(item.order_id,i.product_id)}/></View>:null}</View>})}</View>}/></SafeAreaView>;
}

function SellerOrders({onBack}){
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(false);
  const load=useCallback(async()=>{setLoading(true);try{setRows(await api('/seller-orders'));}catch(e){Alert.alert('訂單載入失敗',e.message)}finally{setLoading(false)}},[]);
  useEffect(()=>{load()},[load]);
  const ship=async orderId=>{try{await api('/seller-orders',{method:'PUT',body:{order_id:orderId,status:'shipped'}});await load();Alert.alert('出貨成功','訂單已更新為已出貨');}catch(e){Alert.alert('出貨失敗',e.message)}};
  return <SafeAreaView style={s.flex}><Header title="訂單管理" onBack={onBack} actionTitle="重新整理" onAction={load}/><FlatList refreshing={loading} onRefresh={load} data={rows} keyExtractor={o=>String(o.order_id)} contentContainerStyle={s.content} renderItem={({item})=><View style={s.card}><Text>買家：{item.buyer_name}</Text><Text>下單時間：{formatTaipeiTime(item.created_at)}</Text><Text>付款方式：{item.payment_method||'未記錄'}</Text><Text>付款狀態：{item.payment_status}</Text><Text>出貨狀態：{item.shipping_status}</Text>{item.items.map(i=><Text key={String(i.product_id)+'-'+i.title}>{i.title} × {i.quantity}（單價 NT$ {i.price_at_purchase}，小計 NT$ {i.line_total}）</Text>)}{item.shipping_status==='未出貨'||item.shipping_status==='備貨中'?<Button title="出貨" onPress={()=>ship(item.order_id)}/>:null}</View>}/></SafeAreaView>;
}

function SellerCenter({onBack,onPurchaseHistory}) {
  const [tab,setTab]=useState('orders');
  return <SafeAreaView style={s.flex}>
    <Header title="賣家中心" onBack={onBack}/>
    <View style={s.navRow}>
      <Pressable style={[s.optionChip,tab==='orders'&&s.optionChipActive]} onPress={()=>setTab('orders')}><Text>訂單管理（含出貨）</Text></Pressable>
      <Pressable style={[s.optionChip,tab==='inventory'&&s.optionChipActive]} onPress={()=>setTab('inventory')}><Text>我的庫存</Text></Pressable>
      <Pressable style={[s.optionChip,tab==='listing'&&s.optionChipActive]} onPress={()=>setTab('listing')}><Text>商品上架</Text></Pressable>
    </View>
    {tab==='orders'?<SellerOrders onBack={onBack}/>:tab==='inventory'?<Inventory key="seller-inventory" onBack={onBack} onOrders={()=>setTab('orders')}/>:<Inventory key="seller-listing" onBack={onBack} onOrders={()=>setTab('orders')} initialListing={true}/>}
  </SafeAreaView>;
}

function Wishes({onBack,onPrivateChat,userId}){
  const [rows,setRows]=useState([]),[text,setText]=useState(''),[tradeType,setTradeType]=useState('求換'),[loading,setLoading]=useState(false);
  const load=useCallback(async()=>{setLoading(true);try{setRows(await api('/wishes'));}catch(e){Alert.alert('許願池',e.message)}finally{setLoading(false)}},[]);
  useEffect(()=>{load()},[load]);
  const post=async()=>{if(!text.trim())return;try{await api('/wishes',{method:'POST',body:{description:text,trade_type:tradeType}});setText('');await load();}catch(e){Alert.alert('發布失敗',e.message)}};
  const remove=wishId=>Alert.alert('刪除聊天','確定要刪除這則聊天嗎？',[{text:'取消',style:'cancel'},{text:'刪除',style:'destructive',onPress:async()=>{try{await api(`/wishes?wish_id=${encodeURIComponent(wishId)}`,{method:'DELETE'});await load();}catch(e){Alert.alert('刪除失敗',e.message)}}}]);
  return <SafeAreaView style={s.flex}><Header title="換物 / 許願池" onBack={onBack} actionTitle="重新整理" onAction={load}/><View style={s.row}><TextInput style={[s.input,{flex:1}]} value={text} onChangeText={setText} placeholder="我想交換..."/><Button title="發布" onPress={post}/></View><View style={s.optionRow}><Pressable style={[s.optionChip,tradeType==='求換'&&s.optionChipActive]} onPress={()=>setTradeType('求換')}><Text>求換</Text></Pressable><Pressable style={[s.optionChip,tradeType==='求購'&&s.optionChipActive]} onPress={()=>setTradeType('求購')}><Text>求購</Text></Pressable></View>
    <FlatList refreshing={loading} onRefresh={load} data={rows} keyExtractor={r=>String(r.wish_id)} contentContainerStyle={s.content} renderItem={({item})=><View style={s.card}><Text style={s.cardTitle}>{item.trade_type} · {item.status}</Text><Text>{item.description}</Text><Text>發布者：{item.username}</Text>{item.target_series_id?<Text>作品編號：{item.target_series_id}</Text>:null}<View style={s.navRow}><Button title="聯繫" onPress={()=>onPrivateChat(item.user_id)}/>{Number(item.user_id)===Number(userId)?<Button title="刪除聊天" color="#b42318" onPress={()=>remove(item.wish_id)}/>:null}</View></View>}/></SafeAreaView>;
}

function PrivateChat({onBack,initialPartnerId,userId}){
  const [conversations,setConversations]=useState([]),[active,setActive]=useState(null),[partner,setPartner]=useState(''),[messages,setMessages]=useState([]),[text,setText]=useState(''),[error,setError]=useState('');
  const [conversationOpen,setConversationOpen]=useState(false);
  const loadConversations=useCallback(async()=>{try{const d=await api('/conversations');setConversations(Array.isArray(d)?d:[]);return d;}catch(e){setError(e.message);return[]}},[]);
  const loadMessages=useCallback(async(roomId=active?.room_id)=>{if(!roomId)return;try{setMessages(await api(`/messages?room_id=${roomId}`));setError('');}catch(e){setError(e.message)}},[active]);
  useEffect(()=>{(async()=>{await loadConversations();if(initialPartnerId){try{const d=await api('/conversations',{method:'POST',body:{user_id:initialPartnerId}});setActive({room_id:d.room_id});setPartner(d.partner_name);await loadMessages(d.room_id);}catch(e){setError(e.message)}}})();},[]);
  useEffect(()=>{if(!active)return;loadMessages(active.room_id);const timer=setInterval(()=>loadMessages(active.room_id),2000);return()=>clearInterval(timer)},[active,loadMessages]);
  const select=async c=>{setActive({room_id:c.room_id});setPartner(c.partner_name);await loadMessages(c.room_id);};
  const send=async()=>{if(!text.trim()||!active)return;try{await api('/messages',{method:'POST',body:{room_id:active.room_id,content:text.trim()}});setText('');await Promise.all([loadMessages(active.room_id),loadConversations()]);}catch(e){Alert.alert('訊息失敗',e.message)}};
  return <SafeAreaView style={s.flex}><Header title={partner||'聊天'} onBack={onBack}/>{error?<Text style={s.errorText}>{error}</Text>:null}<View style={s.chatLayout}><View style={s.compactConversationPicker}><Button title={partner?(partner+' ▾'):('選擇聊天對象 ▾')} onPress={()=>setConversationOpen(v=>!v)}/>{conversationOpen?<ScrollView horizontal style={s.compactConversationList} contentContainerStyle={s.conversationStripCompact}>{conversations.map(item=><Pressable key={String(item.room_id)} style={[s.compactConversationChip,active?.room_id===item.room_id&&s.optionChipActive]} onPress={()=>{setConversationOpen(false);select(item);}}><Text style={s.cardTitle}>{item.partner_name}</Text><Text numberOfLines={1} style={s.muted}>{item.last_message||'尚無訊息'}</Text></Pressable>)}</ScrollView>:null}</View><FlatList style={s.flex} data={messages} keyExtractor={m=>String(m.message_id)} contentContainerStyle={s.chatContent} renderItem={({item})=>{const mine=Number(item.sender_id)===Number(userId);return <View style={[s.chat,mine?s.chatMine:s.chatOther]}><Text>{item.sender_name} · {formatTaipeiTime(item.sent_at)}</Text><Text>{item.content}</Text></View>}} ListEmptyComponent={<Text style={s.empty}>開始與對方聊天吧！</Text>}/></View><View style={s.row}><TextInput style={[s.input,{flex:1}]} value={text} onChangeText={setText} placeholder="輸入訊息…" editable={active!==null}/><Button title="傳送" onPress={send} disabled={active===null}/></View></SafeAreaView>;
}

function Chat({onBack,userId}) {
  const [conversationId,setConversationId]=useState(null),[messages,setMessages]=useState([]),[text,setText]=useState(''),[error,setError]=useState('');
  const load=useCallback(async()=>{if(!conversationId)return;try{setMessages(await api(`/support-messages?conversation_id=${conversationId}`));setError('');}catch(e){setError(e.message)}},[conversationId]);
  useEffect(()=>{let mounted=true;(async()=>{try{const conversations=await api('/support-conversations');const conversation=conversations[0]||await api('/support-conversations',{method:'POST',body:{}});if(mounted)setConversationId(Number(conversation.conversation_id));}catch(e){if(mounted)setError(e.message)}})();return()=>{mounted=false}},[]);
  useEffect(()=>{if(!conversationId)return;load();const timer=setInterval(load,2000);return()=>clearInterval(timer)},[conversationId,load]);
  const send=async()=>{if(!text.trim()||!conversationId)return;try{await api('/support-messages',{method:'POST',body:{conversation_id:conversationId,content:text.trim()}});setText('');await load();}catch(e){Alert.alert('訊息失敗',e.message)}};
  return <SafeAreaView style={s.flex}><Header title="客服" onBack={onBack}/>{error?<Text style={s.errorText}>{error}</Text>:null}<FlatList style={s.flex} data={messages} keyExtractor={m=>String(m.message_id)} contentContainerStyle={s.chatContent} renderItem={({item})=>{const mine=Number(item.sender_id)===Number(userId);return <View style={[s.chat,mine?s.chatMine:s.chatOther]}><Text>{item.sender_name} · {formatTaipeiTime(item.sent_at)}</Text><Text>{item.content}</Text></View>}} ListEmptyComponent={<Text style={s.empty}>傳送訊息即可開始與客服對話</Text>}/><View style={s.row}><TextInput style={[s.input,{flex:1}]} value={text} onChangeText={setText} placeholder="輸入訊息…" editable={conversationId!==null}/><Button title="送出" onPress={send} disabled={conversationId===null}/></View></SafeAreaView>;
}

function Admin({onLogout,userId}) {
  const [tab,setTab]=useState('members');
  const [members,setMembers]=useState([]),[products,setProducts]=useState([]),[conversations,setConversations]=useState([]);
  const [activeConversation,setActiveConversation]=useState(null),[messages,setMessages]=useState([]),[text,setText]=useState('');
  const [loading,setLoading]=useState(false),[error,setError]=useState('');

  const loadMembers=useCallback(async()=>{
    try{setMembers(await api('/staff-users'));}catch(e){setError(e.message);}
  },[]);
  const loadProducts=useCallback(async()=>{
    try{setProducts(await api('/staff-products'));}catch(e){setError(e.message);}
  },[]);
  const loadConversations=useCallback(async()=>{
    try{
      const rows=await api('/support-conversations');
      setConversations(Array.isArray(rows)?rows:[]);
      if(!activeConversation&&rows?.length)setActiveConversation(Number(rows[0].conversation_id));
    }catch(e){setError(e.message);}
  },[activeConversation]);
  const loadMessages=useCallback(async(id=activeConversation)=>{
    if(!id)return;
    try{setMessages(await api(`/support-messages?conversation_id=${encodeURIComponent(id)}`));setError('');}
    catch(e){setError(e.message);}
  },[activeConversation]);

  const refresh=useCallback(async()=>{
    setLoading(true);setError('');
    await Promise.all([loadMembers(),loadProducts(),loadConversations()]);
    setLoading(false);
  },[loadMembers,loadProducts,loadConversations]);
  useEffect(()=>{refresh();},[]);
  useEffect(()=>{
    if(tab==='support')loadConversations();
  },[tab,loadConversations]);
  useEffect(()=>{
    if(!activeConversation)return;
    loadMessages(activeConversation);
    const timer=setInterval(()=>loadMessages(activeConversation),2500);
    return()=>clearInterval(timer);
  },[activeConversation,loadMessages]);

  const toggleMember=async(member)=>{
    const suspended=member.status==='active';
    Alert.alert(suspended?'停用會員':'啟用會員',`確定要${suspended?'停用':'啟用'}「${member.username}」嗎？`,[
      {text:'取消',style:'cancel'},
      {text:suspended?'停用':'啟用',style:suspended?'destructive':'default',onPress:async()=>{
        try{await api('/staff-users',{method:'PUT',body:{user_id:member.user_id,status:suspended?'suspended':'active'}});await loadMembers();}
        catch(e){Alert.alert('會員狀態更新失敗',e.message);}
      }}
    ]);
  };
  const forceDelist=product=>Alert.alert('強制下架商品','確定要強制下架「'+product.title+'」？買家將無法瀏覽或購買，購物車中的商品也會移除。',[
    {text:'取消',style:'cancel'},
    {text:'強制下架',style:'destructive',onPress:async()=>{
      try{await api(`/staff-products/${product.product_id}/force-delisting`,{method:'PUT'});await loadProducts();}
      catch(e){Alert.alert('強制下架失敗',e.message);}
    }}
  ]);
  const restoreProduct=async product=>{
    try{await api(`/staff-products/${product.product_id}/restore`,{method:'PUT'});await loadProducts();}
    catch(e){Alert.alert('恢復上架失敗',e.message);}
  };
  const send=async()=>{
    if(!text.trim()||!activeConversation)return;
    try{await api('/support-messages',{method:'POST',body:{conversation_id:activeConversation,content:text.trim()}});setText('');await Promise.all([loadMessages(activeConversation),loadConversations()]);}
    catch(e){Alert.alert('客服訊息傳送失敗',e.message);}
  };

  return <SafeAreaView style={s.flex}>
    <View style={s.toolbar}><Text style={s.title}>白鵝管理後台</Text><Button title="重新整理" onPress={refresh}/><Button title="登出" onPress={onLogout}/></View>
    <View style={s.navRow}>
      <Pressable style={[s.optionChip,tab==='members'&&s.optionChipActive]} onPress={()=>setTab('members')}><Text>會員管理</Text></Pressable>
      <Pressable style={[s.optionChip,tab==='products'&&s.optionChipActive]} onPress={()=>setTab('products')}><Text>商品管理</Text></Pressable>
      <Pressable style={[s.optionChip,tab==='support'&&s.optionChipActive]} onPress={()=>setTab('support')}><Text>客服</Text></Pressable>
    </View>
    {loading?<ActivityIndicator/>:null}{error?<Text style={s.errorText}>{error}</Text>:null}
    {tab==='members'?<FlatList data={members} keyExtractor={m=>String(m.user_id)} contentContainerStyle={s.content} renderItem={({item})=><View style={s.card}><Text style={s.cardTitle}>{item.username}</Text><Text>{item.email}</Text><Text>角色：{item.role==='admin'?'系統管理員':'一般會員'}　狀態：{item.status==='active'?'啟用中':'已停用'}</Text>{item.role!== 'admin'?<Button title={item.status==='active'?'停用':'啟用'} color={item.status==='active'?'#b42318':'#5a78a8'} onPress={()=>toggleMember(item)}/>:null}</View>}/>:null}
    {tab==='products'?<FlatList data={products} keyExtractor={p=>String(p.product_id)} contentContainerStyle={s.content} renderItem={({item})=>{const forced=item.stock_status==='已下架'&&item.delisting_reason==='admin';return <View style={s.card}><Text style={s.cardTitle}>{item.title}</Text><Text>賣家：{item.seller_name}（{item.seller_email}）</Text><Text>庫存：{item.stock_quantity}　狀態：{item.stock_status}{forced?'（管理員強制下架）':item.delisting_reason==='seller'?'（賣家自行下架）':''}</Text>{forced?<Button title="恢復上架" onPress={()=>restoreProduct(item)}/>:<Button title="強制下架" color="#b42318" onPress={()=>forceDelist(item)}/>}</View>}}/>:null}
    {tab==='support'?<View style={s.chatLayout}>
      <FlatList horizontal data={conversations} keyExtractor={c=>String(c.conversation_id)} contentContainerStyle={s.conversationStrip} renderItem={({item})=><Pressable style={[s.conversationChip,activeConversation===Number(item.conversation_id)&&s.optionChipActive]} onPress={()=>{setActiveConversation(Number(item.conversation_id));loadMessages(Number(item.conversation_id));}}><Text style={s.cardTitle}>{item.customer_name}</Text><Text numberOfLines={1}>{item.last_message||'尚無訊息'}</Text></Pressable>}/>
      <FlatList style={s.flex} data={messages} keyExtractor={m=>String(m.message_id)} contentContainerStyle={s.chatContent} renderItem={({item})=>{const mine=Number(item.sender_id)===Number(userId);return <View style={[s.chat,mine?s.chatMine:s.chatOther]}><Text>{item.sender_name} · {formatTaipeiTime(item.sent_at)}</Text><Text>{item.content}</Text></View>}} ListEmptyComponent={<Text style={s.empty}>{activeConversation?'尚無訊息':'請選擇客服對話'}</Text>}/>
      <View style={s.row}><TextInput style={[s.input,{flex:1}]} value={text} onChangeText={setText} placeholder="輸入客服回覆…" editable={activeConversation!==null}/><Button title="回覆" onPress={send} disabled={activeConversation===null}/></View>
    </View>:null}
  </SafeAreaView>;
}

export default function App(){
  const [user,setUser]=useState(null),[screen,setScreen]=useState('PRODUCTS'),[initialPartnerId,setInitialPartnerId]=useState(null);
  useEffect(()=>{
    StatusBar.setBarStyle('dark-content');
    if(Platform.OS==='android')StatusBar.setBackgroundColor('#f7f4ec');
    (async()=>{
      const [savedToken,savedUser]=await AsyncStorage.multiGet([TOKEN_KEY,USER_KEY]);
      API=DEFAULT_API;
      await AsyncStorage.removeItem('@whitegoose/api_url');
      if(savedToken[1]&&savedUser[1]){
        token=savedToken[1];
        try{
          const me=await api('/users');
          setUser(me);
        }catch(e){
          token=null;
          await AsyncStorage.multiRemove([TOKEN_KEY,USER_KEY]);
          setUser(null);
        }
      }
    })();
  },[]);
  const logout=async()=>{if(token)await api('/users?action=logout',{method:'POST'}).catch(()=>{});token=null;await AsyncStorage.multiRemove([TOKEN_KEY,USER_KEY]);setUser(null);setScreen('PRODUCTS')};
  const openPrivateChat=(partnerId=null)=>{setInitialPartnerId(partnerId);setScreen('PRIVATE_CHAT')};
  if(!user)return <Login onLogin={setUser}/>;
  if(user.role==='admin')return <Admin onLogout={logout} userId={user.user_id}/>;
  if(screen==='CART')return <Cart onBack={()=>setScreen('PRODUCTS')}/>;
  if(screen==='SELLER_CENTER')return <SellerCenter onBack={()=>setScreen('PRODUCTS')} onPurchaseHistory={()=>setScreen('PURCHASE_HISTORY')}/>;
  if(screen==='PURCHASE_HISTORY')return <PurchaseHistory onBack={()=>setScreen('PRODUCTS')}/>;
  if(screen==='WISH')return <Wishes onBack={()=>setScreen('PRODUCTS')} onPrivateChat={openPrivateChat} userId={user.user_id}/>;
  if(screen==='PRIVATE_CHAT')return <PrivateChat onBack={()=>setScreen('PRODUCTS')} initialPartnerId={initialPartnerId} userId={user.user_id}/>;
  if(screen==='CHAT')return <Chat onBack={()=>setScreen('PRODUCTS')} userId={user.user_id}/>;
  return <Products onCart={()=>setScreen('CART')} onChat={()=>openPrivateChat()} onSupport={()=>setScreen('CHAT')} onWishes={()=>setScreen('WISH')} onSellerCenter={()=>setScreen('SELLER_CENTER')} onPurchaseHistory={()=>setScreen('PURCHASE_HISTORY')} onLogout={logout}/>;
}

const s=StyleSheet.create({
  flex:{flex:1,backgroundColor:'#f7f4ec'},center:{flex:1,alignItems:'center',justifyContent:'center',padding:24,paddingTop:48,backgroundColor:'#f7f4ec'},brand:{fontSize:32,fontWeight:'800',color:'#5a78a8'},sub:{marginBottom:24,color:'#777'},toolbar:{flexDirection:'row',alignItems:'center',gap:6,padding:8,paddingTop:Platform.OS==='android'?36:16,paddingBottom:12,flexWrap:'wrap'},title:{fontSize:20,fontWeight:'700',flex:1},input:{borderWidth:1,borderColor:'#d7d2c7',borderRadius:8,padding:10,marginVertical:6,width:'100%',backgroundColor:'#fff'},textArea:{height:100,textAlignVertical:'top'},card:{backgroundColor:'#fff',borderRadius:12,padding:14,marginBottom:10,borderWidth:1,borderColor:'#eee'},cardTitle:{fontSize:17,fontWeight:'700',marginBottom:4},price:{color:'#d66b4c',fontWeight:'700',marginTop:6,fontSize:18},muted:{color:'#777'},empty:{textAlign:'center',marginTop:40,color:'#777'},row:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8},navRow:{flexDirection:'row',flexWrap:'wrap',gap:8,paddingHorizontal:8,paddingTop:4,paddingBottom:8},content:{padding:12,gap:8},linkButton:{marginTop:16,padding:8},linkText:{color:'#5a78a8',fontWeight:'700'},detailTitle:{fontSize:24,fontWeight:'800'},description:{marginVertical:8,lineHeight:22},bundleNotice:{marginTop:8,padding:10,borderRadius:8,backgroundColor:'#fff2d6',borderWidth:1,borderColor:'#e4b765'},bundleTitle:{fontWeight:'700',color:'#80520a',marginBottom:3},productImage:{width:'100%',height:220,borderRadius:12,marginBottom:12},imagePlaceholder:{width:'100%',height:180,borderRadius:12,backgroundColor:'#eee',alignItems:'center',justifyContent:'center',marginBottom:12},listingForm:{maxHeight:'65%',paddingHorizontal:12},label:{fontWeight:'700',marginTop:8},optionRow:{flexDirection:'row',flexWrap:'wrap',gap:6,marginVertical:6},optionChip:{paddingHorizontal:10,paddingVertical:8,borderRadius:16,borderWidth:1,borderColor:'#d7d2c7',backgroundColor:'#fff'},optionChipActive:{backgroundColor:'#dfe8f5',borderColor:'#5a78a8'},selectedImage:{width:'100%',height:180,borderRadius:10,marginVertical:8},cartRow:{flexDirection:'row',alignItems:'center',gap:12,backgroundColor:'#fff',borderRadius:12,padding:14,borderWidth:1,borderColor:'#eee'},quantityControls:{flexDirection:'row',alignItems:'center',gap:10,marginTop:8},quantityButton:{width:32,height:32,alignItems:'center',justifyContent:'center',borderRadius:6,backgroundColor:'#edf1f7'},disabled:{opacity:0.4},quantityButtonText:{fontSize:20,fontWeight:'700',color:'#5a78a8'},quantityValue:{minWidth:24,textAlign:'center',fontWeight:'700'},removeButton:{backgroundColor:'#b42318',paddingHorizontal:14,paddingVertical:10,borderRadius:8},removeButtonText:{color:'#fff',fontWeight:'700'},cartFooter:{paddingHorizontal:16,paddingTop:12,paddingBottom:8,backgroundColor:'#fff',borderTopWidth:1,borderTopColor:'#eee'},cartTotal:{fontSize:18,fontWeight:'700',marginBottom:8,textAlign:'right',color:'#5a78a8'},chat:{padding:10,borderRadius:10,marginBottom:8,maxWidth:'85%'},chatMine:{alignSelf:'flex-end',backgroundColor:'#dcf8c6'},chatOther:{alignSelf:'flex-start',backgroundColor:'#fff',borderWidth:1,borderColor:'#e4e7eb'},chatContent:{padding:12,gap:8},chatLayout:{flex:1},compactConversationPicker:{paddingHorizontal:8,paddingTop:6},compactConversationList:{maxHeight:92,marginTop:4},conversationStripCompact:{gap:6,paddingRight:8},compactConversationChip:{width:180,padding:8,borderRadius:8,borderWidth:1,borderColor:'#ddd',backgroundColor:'#fff'},conversationStrip:{padding:8,gap:8},conversationChip:{width:180,padding:10,borderRadius:10,borderWidth:1,borderColor:'#ddd',backgroundColor:'#fff'},errorText:{color:'#b42318',textAlign:'center',padding:8},reviewSection:{marginTop:16,paddingTop:12,borderTopWidth:1,borderTopColor:'#eee'},reviewAverage:{fontWeight:'700',marginBottom:6},reviewCard:{paddingVertical:8,borderTopWidth:1,borderTopColor:'#f0f0f0'},reviewItem:{marginTop:8,paddingTop:8,borderTopWidth:1,borderTopColor:'#eee'},reviewForm:{marginTop:8}
});
