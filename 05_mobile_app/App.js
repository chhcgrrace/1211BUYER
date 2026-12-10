import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,Button,FlatList,Pressable,SafeAreaView,StyleSheet,Text,TextInput,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DEFAULT_API='http://107.22.16.147/第3組_白鵝交易平台/06_backend_web/api.php';
const URL_KEY='@whitegoose/api_url';
let API=DEFAULT_API,token=null;

async function api(path,options={}) {
  const headers={'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(API+path,{...options,headers:{...headers,...options.headers},body:options.body?JSON.stringify(options.body):undefined});
  const d=await r.json();
  if(!r.ok)throw new Error(d.message||'請求失敗');
  return d;
}

function Login({onLogin}){
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [url,setUrl]=useState(API);
  const [busy,setBusy]=useState(false);
  const submit=async()=>{
    setBusy(true);
    try{API=url.replace(/\/+$/,'');await AsyncStorage.setItem(URL_KEY,API);const d=await api('/users?action=login',{method:'POST',body:{email,password}});token=d.token;onLogin(d.user);}catch(e){Alert.alert('登入失敗',e.message);}finally{setBusy(false);}
  };
  return <SafeAreaView style={s.center}><Text style={s.brand}>白鵝(buyer)</Text><Text style={s.sub}>動漫周邊交易平台</Text><TextInput style={s.input} value={url} onChangeText={setUrl} autoCapitalize="none"/><TextInput style={s.input} value={email} onChangeText={setEmail} autoCapitalize="none" placeholder="Email"/><TextInput style={s.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="密碼"/> {busy?<ActivityIndicator/>:<Button title="登入" onPress={submit}/>}</SafeAreaView>;
}

function Products({onCart,onChat,onWishes,onInventory,onLogout}){
  const [items,setItems]=useState([]),[offset,setOffset]=useState(0),[loading,setLoading]=useState(false),[done,setDone]=useState(false);
  const load=useCallback(async(reset=false)=>{
    if(loading||done&&!reset)return;setLoading(true);
    try{const at=reset?0:offset;const d=await api(`/products?limit=20&offset=${at}`);const list=Array.isArray(d)?d:[];setItems(reset?list:[...items,...list]);setOffset(at+list.length);if(list.length<20)setDone(true);}catch(e){Alert.alert('載入失敗',e.message);}finally{setLoading(false);}
  },[loading,done,offset,items]);
  useEffect(()=>{load(true)},[]);
  const refresh=()=>{setDone(false);load(true)};
  const add=async(productId)=>{try{await api('/cart',{method:'POST',body:{product_id:productId,quantity:1}});Alert.alert('購物車','已加入');}catch(e){Alert.alert('加入失敗',e.message)}};
  return <SafeAreaView style={s.flex}><View style={s.toolbar}><Text style={s.title}>商品列表</Text><Button title="我的庫存" onPress={onInventory}/><Button title="購物車" onPress={onCart}/><Button title="許願池" onPress={onWishes}/><Button title="客服" onPress={onChat}/><Button title="登出" onPress={onLogout}/></View><FlatList data={items} keyExtractor={p=>String(p.product_id)} refreshing={loading} onRefresh={refresh} onEndReached={()=>load(false)} onEndReachedThreshold={0.5} contentContainerStyle={{padding:12}} renderItem={({item})=><View style={s.card}><Text style={s.cardTitle}>{item.title}</Text><Text>{item.series_name||''} / {item.character_name||''}</Text><Text>賣家：{item.seller_name}</Text>{item.required_products?<View style={s.bundleNotice}><Text style={s.bundleTitle}>綁物商品</Text><Text>結帳時必須同時購買：{item.required_products}</Text></View>:null}<Text style={s.price}>NT$ {item.price}</Text><Text>賣家庫存：{item.stock_quantity} 件</Text><Button title={Number(item.stock_quantity)>0?'加入購物車':'已售完'} disabled={Number(item.stock_quantity)<1} onPress={()=>add(item.product_id)}/></View>} ListFooterComponent={loading?<ActivityIndicator/>:null}/></SafeAreaView>;
}

function Inventory({onBack}){
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(false);
  const load=useCallback(async()=>{setLoading(true);try{const d=await api('/inventory');setRows(Array.isArray(d)?d:[]);}catch(e){Alert.alert('庫存載入失敗',e.message);}finally{setLoading(false);}},[]);
  useEffect(()=>{load()},[load]);
  return <SafeAreaView style={s.flex}><View style={s.toolbar}><Button title="返回" onPress={onBack}/><Text style={s.title}>我的庫存</Text></View><FlatList data={rows} keyExtractor={item=>String(item.product_id)} refreshing={loading} onRefresh={load} contentContainerStyle={{padding:12}} renderItem={({item})=><View style={s.card}><Text style={s.cardTitle}>{item.title}</Text><Text>{item.series_name||''} / {item.character_name||''}</Text><Text>目前庫存：{Number(item.stock_quantity)} 件</Text><Text>狀態：{item.stock_status}</Text></View>} ListEmptyComponent={loading?<ActivityIndicator/>:<Text style={s.empty}>目前沒有庫存商品</Text>}/></SafeAreaView>;
}

function Cart({onBack}){
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(false),[updatingCartId,setUpdatingCartId]=useState(null);
  const load=useCallback(async()=>{setLoading(true);try{const d=await api('/cart');setRows(Array.isArray(d)?d:[]);}catch(e){Alert.alert('購物車',e.message);}finally{setLoading(false);} },[]);
  useEffect(()=>{load()},[load]);
  const totalAmount=rows.reduce((total,item)=>total+Math.round(Number(item.price)*100)*Number(item.quantity),0)/100;
  const changeQuantity=async(item,change)=>{
    if(updatingCartId!==null)return;
    const quantity=Number(item.quantity)+change;
    if(quantity<1||quantity>Number(item.stock_quantity))return;
    setUpdatingCartId(item.cart_id);
    try{
      await api('/cart',{method:'PUT',body:{cart_id:item.cart_id,quantity}});
      setRows(current=>current.map(row=>String(row.cart_id)===String(item.cart_id)?{...row,quantity}:row));
    }catch(e){Alert.alert('更新數量失敗',e.message);}
    finally{setUpdatingCartId(null);}
  };
  const remove=(item)=>Alert.alert('刪除購物車商品','確定要移除「'+item.title+'」嗎？',[{text:'取消',style:'cancel'},{text:'刪除',style:'destructive',onPress:async()=>{try{await api(`/cart?cart_id=${encodeURIComponent(item.cart_id)}`,{method:'DELETE'});setRows(current=>current.filter(row=>String(row.cart_id)!==String(item.cart_id)));}catch(e){Alert.alert('刪除失敗',e.message);}}}]);
  const checkout=async()=>{try{const d=await api('/orders',{method:'POST',body:{}});setRows([]);Alert.alert('下單成功','訂單 '+d.order_id+'，總額 NT$ '+d.total_amount);}catch(e){Alert.alert('結帳失敗',e.message)}};
  return <SafeAreaView style={s.flex}>
    <View style={s.toolbar}><Button title="返回" onPress={onBack}/><Text style={s.title}>購物車</Text></View>
    {loading?<ActivityIndicator style={s.flex}/>:<FlatList style={s.flex} data={rows} keyExtractor={r=>String(r.cart_id)} contentContainerStyle={s.cartList} renderItem={({item})=>{
      const quantity=Number(item.quantity),stock=Number(item.stock_quantity),updating=updatingCartId!==null;
      return <View style={s.cartRow}>
        <View style={s.cartDetails}>
          <Text style={s.cardTitle}>{item.title}</Text>
          <Text>單價：NT$ {item.price}</Text>
          <View style={s.quantityControls}>
            <Pressable accessibilityRole="button" accessibilityLabel={'減少 '+item.title+' 數量'} disabled={updating||quantity<=1} style={[s.quantityButton,(updating||quantity<=1)&&s.quantityButtonDisabled]} onPress={()=>changeQuantity(item,-1)}><Text style={s.quantityButtonText}>-</Text></Pressable>
            <Text style={s.quantityValue}>數量：{quantity}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={'增加 '+item.title+' 數量'} disabled={updating||quantity>=stock} style={[s.quantityButton,(updating||quantity>=stock)&&s.quantityButtonDisabled]} onPress={()=>changeQuantity(item,1)}><Text style={s.quantityButtonText}>+</Text></Pressable>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={'刪除 '+item.title} disabled={updating} style={[s.removeButton,updating&&s.quantityButtonDisabled]} onPress={()=>remove(item)}><Text style={s.removeButtonText}>刪除</Text></Pressable>
      </View>;
    }} ListEmptyComponent={<Text style={s.empty}>購物車是空的</Text>}/>}
    <View style={s.cartFooter}>
      <Text style={s.cartTotal}>{loading?'總金額：計算中…':'總金額：NT$ '+totalAmount.toLocaleString('zh-TW',{maximumFractionDigits:2})}</Text>
      <Button title="結帳" onPress={checkout} disabled={loading||rows.length===0||updatingCartId!==null}/>
    </View>
  </SafeAreaView>;
}

function Wishes({onBack,onChat,userId}){
  const [rows,setRows]=useState([]),[text,setText]=useState('');
  const load=useCallback(async()=>{try{const d=await api('/wishes');setRows(Array.isArray(d)?d:[]);}catch(e){Alert.alert('許願池',e.message)}},[]);
  useEffect(()=>{load()},[load]);
  const post=async()=>{if(!text.trim())return;try{await api('/wishes',{method:'POST',body:{description:text,trade_type:'求換'}});setText('');load();}catch(e){Alert.alert('發布失敗',e.message)}};
  const remove=wishId=>Alert.alert('刪除留言','確定要刪除這則留言嗎？',[{text:'取消',style:'cancel'},{text:'刪除',style:'destructive',onPress:async()=>{try{await api(`/wishes?wish_id=${encodeURIComponent(wishId)}`,{method:'DELETE'});await load();}catch(e){Alert.alert('刪除失敗',e.message)}}}]);
  return <SafeAreaView style={s.flex}><View style={s.toolbar}><Button title="返回" onPress={onBack}/><Text style={s.title}>換物 / 許願池</Text></View><View style={s.row}><TextInput style={[s.input,{flex:1}]} value={text} onChangeText={setText} placeholder="我想交換..."/><Button title="發布" onPress={post}/></View><FlatList data={rows} keyExtractor={r=>String(r.wish_id)} renderItem={({item})=><View style={s.card}><Text style={s.cardTitle}>{item.trade_type} · {item.status}</Text><Text>{item.description}</Text><Text>發布者：{item.username}</Text><Button title="開啟私訊" onPress={onChat}/>{Number(item.user_id)===Number(userId)?<Button title="刪除留言" color="#b42318" onPress={()=>remove(item.wish_id)}/>:null}</View>}/></SafeAreaView>;
}

function Chat({onBack,userId}){
  const [room,setRoom]=useState(1),[messages,setMessages]=useState([]),[text,setText]=useState('');
  const timer=useRef(null);
  const load=useCallback(async()=>{try{const d=await api(`/messages?room_id=${room}`);setMessages(Array.isArray(d)?d:[]);}catch(e){}},[room]);
  useEffect(()=>{load();timer.current=setInterval(load,2000);return()=>clearInterval(timer.current)},[load]);
  const send=async()=>{if(!text.trim())return;try{await api(`/messages?room_id=${room}`,{method:'POST',body:{receiver_id:1,content:text}});setText('');load();}catch(e){Alert.alert('訊息失敗',e.message)}};
  return <SafeAreaView style={s.flex}><View style={s.toolbar}><Button title="返回" onPress={onBack}/><Text style={s.title}>即時客服 / 私訊</Text></View><FlatList data={messages} keyExtractor={m=>String(m.message_id)} renderItem={({item})=><View style={s.chat}><Text>{item.content}</Text></View>}/><View style={s.row}><TextInput style={[s.input,{flex:1}]} value={text} onChangeText={setText} placeholder="輸入訊息"/><Button title="送出" onPress={send}/></View></SafeAreaView>;
}

export default function App(){
  const [user,setUser]=useState(null),[screen,setScreen]=useState('PRODUCTS');
  useEffect(()=>{AsyncStorage.getItem(URL_KEY).then(v=>{if(v)API=v})},[]);
  const logout=()=>{if(token)fetch(API+'/users?action=logout',{method:'POST',headers:{Authorization:'Bearer '+token}}).catch(()=>{});token=null;setUser(null);}
  if(!user)return <Login onLogin={setUser}/>;
  if(screen==='CART')return <Cart onBack={()=>setScreen('PRODUCTS')}/>;
  if(screen==='INVENTORY')return <Inventory onBack={()=>setScreen('PRODUCTS')}/>;
  if(screen==='WISH')return <Wishes onBack={()=>setScreen('PRODUCTS')} onChat={()=>setScreen('CHAT')} userId={user.user_id}/>;
  if(screen==='CHAT')return <Chat onBack={()=>setScreen('PRODUCTS')} userId={user.user_id}/>;
  return <Products onCart={()=>setScreen('CART')} onChat={()=>setScreen('CHAT')} onWishes={()=>setScreen('WISH')} onInventory={()=>setScreen('INVENTORY')} onLogout={logout}/>;
}

const s=StyleSheet.create({flex:{flex:1,backgroundColor:'#f7f4ec'},center:{flex:1,alignItems:'center',justifyContent:'center',padding:24,backgroundColor:'#f7f4ec'},brand:{fontSize:32,fontWeight:'800',color:'#5a78a8'},sub:{marginBottom:24,color:'#777'},toolbar:{flexDirection:'row',alignItems:'center',gap:6,padding:8,flexWrap:'wrap'},title:{fontSize:20,fontWeight:'700',flex:1},input:{borderWidth:1,borderColor:'#d7d2c7',borderRadius:8,padding:10,marginVertical:6,width:'100%',backgroundColor:'#fff'},card:{backgroundColor:'#fff',borderRadius:12,padding:14,marginBottom:10,borderWidth:1,borderColor:'#eee'},cartList:{flexGrow:1,padding:12},cartRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,backgroundColor:'#fff',borderRadius:12,padding:14,marginHorizontal:12,marginBottom:10,borderWidth:1,borderColor:'#eee'},cartDetails:{flex:1},quantityControls:{flexDirection:'row',alignItems:'center',gap:10,marginTop:8},quantityButton:{width:32,height:32,alignItems:'center',justifyContent:'center',borderRadius:6,backgroundColor:'#edf1f7'},quantityButtonDisabled:{opacity:0.4},quantityButtonText:{fontSize:20,fontWeight:'700',color:'#5a78a8'},quantityValue:{minWidth:24,textAlign:'center',fontWeight:'700'},cartFooter:{paddingHorizontal:16,paddingTop:12,paddingBottom:8,backgroundColor:'#fff',borderTopWidth:1,borderTopColor:'#eee'},cartTotal:{fontSize:18,fontWeight:'700',marginBottom:8,textAlign:'right',color:'#5a78a8'},removeButton:{backgroundColor:'#b42318',paddingHorizontal:14,paddingVertical:10,borderRadius:8},removeButtonText:{color:'#fff',fontWeight:'700'},cardTitle:{fontSize:17,fontWeight:'700',marginBottom:4},bundleNotice:{marginTop:8,padding:10,borderRadius:8,backgroundColor:'#fff2d6',borderWidth:1,borderColor:'#e4b765'},bundleTitle:{fontWeight:'700',color:'#80520a',marginBottom:3},price:{color:'#d66b4c',fontWeight:'700',marginTop:6},empty:{textAlign:'center',marginTop:40,color:'#777'},row:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8},chat:{alignSelf:'flex-start',backgroundColor:'#fff',padding:10,borderRadius:10,margin:8,maxWidth:'80%'}});
