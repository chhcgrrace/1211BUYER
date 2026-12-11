<?php
date_default_timezone_set('Asia/Taipei');
header('Content-Type: application/json; charset=UTF-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }

$config = parse_ini_file('db.ini');
if (!$config) { http_response_code(500); echo json_encode(['message'=>'無法讀取 db.ini']); exit; }
try {
  $pdo = new PDO(
    'mysql:host='.$config['host'].';dbname='.$config['dbname'].';charset=utf8mb4;port='.($config['port']??3306),
    $config['user'], $config['password'],
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]
  );
  $pdo->exec("SET time_zone = '+08:00'");
} catch (Throwable $e) { http_response_code(500); echo json_encode(['message'=>'MariaDB連線失敗']); exit; }

const TOKEN_TTL=604800;
$secret=$config['token_secret'] ?? 'change-this-to-a-long-random-secret';
function out($status,$data){http_response_code($status);echo json_encode($data,JSON_UNESCAPED_UNICODE);exit;}
function readJson(){return json_decode(file_get_contents('php://input'),true)?:[];}
function b64u($v){return rtrim(strtr(base64_encode($v),'+/','-_'),'=');}
function ub64($v){$padding=(4-(strlen($v)%4))%4;return base64_decode(strtr($v,'-_','+/').str_repeat('=',$padding));}
function issueToken($uid){global $secret; $body=b64u(json_encode(['uid'=>(int)$uid,'exp'=>time()+TOKEN_TTL])); return $body.'.'.b64u(hash_hmac('sha256',$body,$secret,true));}
function tokenFromRequest(){
  $h=$_SERVER['HTTP_AUTHORIZATION']??$_SERVER['REDIRECT_HTTP_AUTHORIZATION']??'';
  if(preg_match('/^Bearer\s+(.+)$/i',trim($h),$m))return trim($m[1]);
  return trim($_SERVER['HTTP_X_AUTH_TOKEN']??'');
}
function auth($pdo){
  global $secret;
  $token=tokenFromRequest();
  $p=explode('.',$token);
  if(count($p)!==2)out(401,['message'=>'未登入']);
  $expected=b64u(hash_hmac('sha256',$p[0],$secret,true));
  if(!hash_equals($expected,$p[1]))out(401,['message'=>'無效權杖']);
  $payload=json_decode(ub64($p[0]),true);
  if(!$payload||($payload['exp']??0)<time())out(401,['message'=>'登入已過期']);
  $hash=hash('sha256',$token);
  $q=$pdo->prepare('SELECT 1 FROM Revoked_Tokens WHERE token_hash=?');$q->execute([$hash]);if($q->fetch())out(401,['message'=>'權杖已登出']);
  $q=$pdo->prepare('SELECT user_id,username,email,role,status FROM Users WHERE user_id=?');$q->execute([(int)$payload['uid']]);$u=$q->fetch();
  if(!$u)out(401,['message'=>'帳號不存在']);
  if($u['status']!=='active')out(403,['message'=>'帳號已停用','code'=>'ACCOUNT_SUSPENDED']);
  $u['_token']=$token; return $u;
}
function requireAdmin($pdo){$u=auth($pdo);if($u['role']!=='admin')out(403,['message'=>'權限不足']);return $u;}
function requireSupportAdmin($pdo){$u=auth($pdo);if($u['role']!=='admin'||strtolower($u['email'])!=='admin@whitegoose.com')out(403,['message'=>'僅客服管理員可使用此功能']);return $u;}
function intParam($value,$fallback=0){$v=filter_var($value,FILTER_VALIDATE_INT);return $v===false?$fallback:(int)$v;}
function textLength($value){if(function_exists('mb_strlen'))return mb_strlen($value,'UTF-8');$length=preg_match_all('/./us',$value);return $length===false?strlen($value):$length;}
function ensureProductImageDirectory(){
  $directory=__DIR__.'/product_image';
  if(!is_dir($directory)&&!mkdir($directory,0775,true)&&!is_dir($directory)){
    out(500,['message'=>'無法建立商品圖片儲存資料夾']);
  }
  if(!is_writable($directory))@chmod($directory,0775);
  if(!is_writable($directory))out(500,['message'=>'商品圖片資料夾沒有寫入權限','path'=>$directory]);
  return $directory;
}
function storeUploadedProductImage($image){
  if(!isset($image['tmp_name'])||$image['error']!==UPLOAD_ERR_OK)return null;
  if(!is_uploaded_file($image['tmp_name'])&&(!is_file($image['tmp_name'])||!is_readable($image['tmp_name'])))out(400,['message'=>'上傳的圖片無效']);
  if($image['size']>5*1024*1024)out(400,['message'=>'圖片大小不可超過 5 MB']);
  if(!class_exists('finfo'))out(500,['message'=>'伺服器未啟用圖片類型驗證功能']);
  $mime=(new finfo(FILEINFO_MIME_TYPE))->file($image['tmp_name']);
  $imageTypes=['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'];
  if(!isset($imageTypes[$mime]))out(400,['message'=>'圖片格式僅支援 JPEG、PNG 或 WebP']);
  $imageInfo=@getimagesize($image['tmp_name']);
  if($imageInfo===false||$imageInfo['mime']!==$mime||(int)$imageInfo[0]<1||(int)$imageInfo[1]<1||(int)$imageInfo[0]>10000||(int)$imageInfo[1]>10000||(int)$imageInfo[0]*(int)$imageInfo[1]>50000000)out(400,['message'=>'圖片內容無效或尺寸過大']);
  $directory=ensureProductImageDirectory();
  $filename=bin2hex(random_bytes(16)).'.'.$imageTypes[$mime];
  $destination=$directory.'/'.$filename;
  $saved=move_uploaded_file($image['tmp_name'],$destination);
  if(!$saved)$saved=@copy($image['tmp_name'],$destination);
  if(!$saved||!is_file($destination))out(500,['message'=>'無法儲存商品圖片','path'=>'product_image/'.$filename]);
  return 'product_image/'.$filename;
}

$path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);
$pathInfo=$_SERVER['PATH_INFO']??preg_replace('#^.*?/api\.php#','',$path);
$parts=array_values(array_filter(explode('/',$pathInfo)));
$resource=$parts[0]??'';
$method=$_SERVER['REQUEST_METHOD'];
$action=$_GET['action']??null;

set_exception_handler(function($e){out(500,['message'=>'伺服器錯誤','detail'=>$e->getMessage()]);});

switch($resource){
case 'users':
  if($method==='POST'&&$action==='login'){
    $b=readJson();$q=$pdo->prepare('SELECT * FROM Users WHERE email=?');$q->execute([$b['email']??'']);$u=$q->fetch();
    if(!$u||!password_verify($b['password']??'',$u['password_hash']))out(401,['message'=>'帳號或密碼錯誤']);
    if($u['status']!=='active')out(403,['message'=>'帳號已停用']);
    out(200,['token'=>issueToken($u['user_id']),'user'=>$u,'home'=>$u['role']==='admin'?'admin.html':'index.html']);
  }
  if($method==='POST'&&$action==='logout'){
    $u=auth($pdo);$token=$u['_token'];$payload=json_decode(ub64(explode('.',$token)[0]),true);
    $q=$pdo->prepare('INSERT IGNORE INTO Revoked_Tokens(token_hash,user_id,expires_at) VALUES(?,?,FROM_UNIXTIME(?))');
    $q->execute([hash('sha256',$token),(int)$u['user_id'],$payload['exp']]);out(200,['message'=>'已登出']);
  }
  if($method==='POST'){
    $b=readJson();
    $username=is_string($b['username']??null)?trim($b['username']):'';
    $email=is_string($b['email']??null)?trim($b['email']):'';
    $password=is_string($b['password']??null)?$b['password']:'';
    $confirmation=is_string($b['password_confirmation']??null)?$b['password_confirmation']:'';
    if($username===''||textLength($username)>50)out(400,['message'=>'使用者名稱須為 1 至 50 個字元']);
    if(textLength($email)>100||!filter_var($email,FILTER_VALIDATE_EMAIL))out(400,['message'=>'請輸入有效的 Email']);
    if(textLength($password)<6)out(400,['message'=>'密碼至少需要 6 個字元']);
    if($password!==$confirmation)out(400,['message'=>'兩次輸入的密碼不一致']);
    $q=$pdo->prepare('SELECT 1 FROM Users WHERE email=?');$q->execute([$email]);if($q->fetch())out(409,['message'=>'Email 已註冊']);
    $q=$pdo->prepare('INSERT INTO Users(username,email,password_hash,role) VALUES(?,?,?,\'customer\')');
    $q->execute([$username,$email,password_hash($password,PASSWORD_BCRYPT)]);
    out(201,['message'=>'註冊成功','user_id'=>$pdo->lastInsertId()]);
  }
  if($method==='GET'){ $u=auth($pdo); unset($u['_token'],$u['password_hash']); out(200,$u); }
  break;

case 'series':
  $q=$pdo->query('SELECT * FROM Anime_Series ORDER BY series_id');out(200,$q->fetchAll());
case 'characters':
  $q=$pdo->prepare('SELECT * FROM Characters WHERE (?=0 OR series_id=?) ORDER BY character_name');
  $sid=intParam($_GET['series_id']??0);$q->execute([$sid,$sid]);out(200,$q->fetchAll());
case 'products':
  if($method==='GET'){
    $viewer=null;
    if(tokenFromRequest()!=='')$viewer=auth($pdo);
    $id=intParam($parts[1]??($_GET['product_id']??0));
    if($id){$sql='SELECT p.*,u.username AS seller_name,s.series_name,c.character_name,(SELECT GROUP_CONCAT(rp.title ORDER BY rp.product_id SEPARATOR \'、\') FROM Product_Bundles pb JOIN Products rp ON rp.product_id=pb.required_product_id WHERE pb.main_product_id=p.product_id) AS required_products FROM Products p JOIN Users u ON u.user_id=p.seller_id LEFT JOIN Anime_Series s ON s.series_id=p.series_id LEFT JOIN Characters c ON c.character_id=p.character_id WHERE p.product_id=? AND p.stock_status<>\'已下架\'';$params=[$id];if($viewer){$sql.=' AND p.seller_id<>?';$params[]=(int)$viewer['user_id'];}$q=$pdo->prepare($sql);$q->execute($params);$p=$q->fetch();if(!$p)out(404,['message'=>'商品不存在']);
      $rq=$pdo->prepare('SELECT r.review_id,r.rating,r.comment,r.created_at,u.username FROM Reviews r JOIN Users u ON u.user_id=r.reviewer_id WHERE r.product_id=? ORDER BY r.created_at DESC,r.review_id DESC');
      $rq->execute([$id]);$reviews=$rq->fetchAll();
      $p['reviews']=$reviews;
      $p['review_count']=count($reviews);
      $p['review_average']=$reviews?round(array_sum(array_map(fn($r)=>(int)$r['rating'],$reviews))/count($reviews),1):null;
      out(200,$p);
    }
    $limit=max(1,min(20,intParam($_GET['limit']??20,20)));
    $page=max(1,intParam($_GET['page']??1,1));
    $offset=isset($_GET['page'])
      ?($page-1)*$limit
      :max(0,intParam($_GET['offset']??0,0));
    $where=['p.stock_status<>\'已下架\''];$params=[];
    if($viewer){$where[]='p.seller_id<>?';$params[]=(int)$viewer['user_id'];}
    if(isset($_GET['series_id'])){$where[]='p.series_id=?';$params[]=intParam($_GET['series_id']);}
    $countSql='SELECT COUNT(*) AS total FROM Products p';
    $countWhere=['p.stock_status<>\'已下架\''];
    if($viewer)$countWhere[]='p.seller_id<>?';
    if(isset($_GET['series_id']))$countWhere[]='p.series_id=?';
    $countSql.=' WHERE '.implode(' AND ',array_values(array_unique($countWhere)));
    $countParams=[];
    if($viewer)$countParams[]=(int)$viewer['user_id'];
    if(isset($_GET['series_id']))$countParams[]=intParam($_GET['series_id']);

    $sql='SELECT p.*,u.username AS seller_name,s.series_name,c.character_name,(SELECT GROUP_CONCAT(rp.title ORDER BY rp.product_id SEPARATOR \'、\') FROM Product_Bundles pb JOIN Products rp ON rp.product_id=pb.required_product_id WHERE pb.main_product_id=p.product_id) AS required_products FROM Products p JOIN Users u ON u.user_id=p.seller_id LEFT JOIN Anime_Series s ON s.series_id=p.series_id LEFT JOIN Characters c ON c.character_id=p.character_id';
    if($where)$sql.=' WHERE '.implode(' AND ',$where);$sql.=' ORDER BY p.created_at DESC LIMIT ? OFFSET ?';
    $q=$pdo->prepare($sql);foreach($params as $i=>$v)$q->bindValue($i+1,$v,PDO::PARAM_INT);$q->bindValue(count($params)+1,$limit,PDO::PARAM_INT);$q->bindValue(count($params)+2,$offset,PDO::PARAM_INT);$q->execute();$items=$q->fetchAll();

    if(isset($_GET['page'])){
      $cq=$pdo->prepare($countSql);$cq->execute($countParams);$total=(int)$cq->fetchColumn();
      $totalPages=max(1,(int)ceil($total/$limit));
      if($page>$totalPages)$page=$totalPages;
      if($page!==max(1,intParam($_GET['page']??1,1))){
        $offset=($page-1)*$limit;
        $q=$pdo->prepare($sql);foreach($params as $i=>$v)$q->bindValue($i+1,$v,PDO::PARAM_INT);$q->bindValue(count($params)+1,$limit,PDO::PARAM_INT);$q->bindValue(count($params)+2,$offset,PDO::PARAM_INT);$q->execute();$items=$q->fetchAll();
      }
      out(200,['data'=>$items,'total'=>$total,'totalPages'=>$totalPages,'page'=>$page,'limit'=>$limit]);
    }
    out(200,$items);
  }
  $u=auth($pdo);
  if($method==='POST'){
    $b=stripos($_SERVER['CONTENT_TYPE']??'','multipart/form-data')===0?$_POST:readJson();
    $title=is_string($b['title']??null)?trim($b['title']):'';
    $description=is_string($b['description']??null)?trim($b['description']):'';
    $priceValue=$b['price']??null;
    $quantityValue=$b['stock_quantity']??null;
    if($title===''||textLength($title)>100)out(400,['message'=>'商品名稱須為 1 至 100 個字元']);
    if(textLength($description)>1000)out(400,['message'=>'商品描述不可超過 1000 個字元']);
    if(!is_numeric($priceValue)||!is_finite((float)$priceValue)||(float)$priceValue<=0||(float)$priceValue>99999999.99)out(400,['message'=>'價格須大於 0 且不可超過 99,999,999.99']);
    $priceCents=round((float)$priceValue*100);
    if(abs((float)$priceValue*100-$priceCents)>0.0001)out(400,['message'=>'價格最多只能有兩位小數']);
    $quantity=filter_var($quantityValue,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>2147483647]]);
    if($quantity===false)out(400,['message'=>'庫存數量須為大於 0 的整數']);
    $seriesId=null;
    if(($b['series_id']??'')!==''){
      $seriesId=filter_var($b['series_id'],FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
      if($seriesId===false)out(400,['message'=>'作品資料不正確']);
      $q=$pdo->prepare('SELECT 1 FROM Anime_Series WHERE series_id=?');$q->execute([$seriesId]);
      if(!$q->fetchColumn())out(400,['message'=>'選擇的作品不存在']);
    }
    $characterId=null;
    if(($b['character_id']??'')!==''){
      $characterId=filter_var($b['character_id'],FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
      if($characterId===false||$seriesId===null)out(400,['message'=>'請先選擇有效的作品與角色']);
      $q=$pdo->prepare('SELECT 1 FROM Characters WHERE character_id=? AND series_id=?');$q->execute([$characterId,$seriesId]);
      if(!$q->fetchColumn())out(400,['message'=>'角色不屬於所選作品']);
    }
    $imagePath=null;
    if(isset($_FILES['image'])&&$_FILES['image']['error']!==UPLOAD_ERR_NO_FILE){
      if($_FILES['image']['error']!==UPLOAD_ERR_OK)out(400,['message'=>'圖片上傳失敗，請重新選擇圖片']);
      $imagePath=storeUploadedProductImage($_FILES['image']);
    }
    try{
      $q=$pdo->prepare('INSERT INTO Products(seller_id,series_id,character_id,title,description,image_path,price,stock_quantity) VALUES(?,?,?,?,?,?,?,?)');
      $q->execute([$u['user_id'],$seriesId,$characterId,$title,$description,$imagePath,number_format($priceCents/100,2,'.',''),$quantity]);
    }catch(Throwable $e){
      if($imagePath!==null){$savedImage=__DIR__.'/'.$imagePath;if(is_file($savedImage)&&!unlink($savedImage))error_log('Failed to remove product image after database insert failure: '.$savedImage);}
      throw $e;
    }
    out(201,['message'=>'商品刊登成功','product_id'=>$pdo->lastInsertId()]);
  }
  if($method==='PUT'){
    $id=intParam($parts[1]??($_GET['product_id']??0));
    if($id<1)out(400,['message'=>'商品編號不正確']);
    $pdo->beginTransaction();
    $q=$pdo->prepare('SELECT stock_status,delisting_reason,stock_status_before_delisting,stock_quantity,image_path,series_id,character_id FROM Products WHERE product_id=? AND seller_id=? FOR UPDATE');$q->execute([$id,$u['user_id']]);$product=$q->fetch();
    if(!$product){$pdo->rollBack();out(404,['message'=>'找不到你的商品']);}
    $b=stripos($_SERVER['CONTENT_TYPE']??'','multipart/form-data')===0?$_POST:readJson();
    $isEdit=isset($b['title'])||isset($b['price'])||isset($b['stock_quantity'])||isset($b['series_id'])||isset($b['character_id'])||isset($b['description'])||isset($_FILES['image']);
    if($isEdit){
      $title=is_string($b['title']??null)?trim($b['title']):'';
      $description=is_string($b['description']??null)?trim($b['description']):'';
      $priceValue=$b['price']??null;
      $quantityValue=$b['stock_quantity']??null;
      if($title===''||textLength($title)>100)out(400,['message'=>'商品名稱須為 1 至 100 個字元']);
      if(textLength($description)>1000)out(400,['message'=>'商品描述不可超過 1000 個字元']);
      if(!is_numeric($priceValue)||(float)$priceValue<=0||(float)$priceValue>99999999.99)out(400,['message'=>'價格須大於 0 且不可超過 99,999,999.99']);
      $priceCents=round((float)$priceValue*100);
      if(abs((float)$priceValue*100-$priceCents)>0.0001)out(400,['message'=>'價格最多只能有兩位小數']);
      $quantity=filter_var($quantityValue,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>2147483647]]);
      if($quantity===false)out(400,['message'=>'庫存數量須為大於 0 的整數']);
      $seriesId=null;
      if(($b['series_id']??'')!==''){
        $seriesId=filter_var($b['series_id'],FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if($seriesId===false)out(400,['message'=>'作品資料不正確']);
        $q=$pdo->prepare('SELECT 1 FROM Anime_Series WHERE series_id=?');$q->execute([$seriesId]);if(!$q->fetchColumn())out(400,['message'=>'選擇的作品不存在']);
      }
      $characterId=null;
      if(($b['character_id']??'')!==''){
        $characterId=filter_var($b['character_id'],FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if($characterId===false||$seriesId===null)out(400,['message'=>'請先選擇有效的作品與角色']);
        $q=$pdo->prepare('SELECT 1 FROM Characters WHERE character_id=? AND series_id=?');$q->execute([$characterId,$seriesId]);if(!$q->fetchColumn())out(400,['message'=>'角色不屬於所選作品']);
      }
      $imagePath=$product['image_path'];
      if(isset($_FILES['image'])&&$_FILES['image']['error']!==UPLOAD_ERR_NO_FILE){
        if($_FILES['image']['error']!==UPLOAD_ERR_OK)out(400,['message'=>'圖片上傳失敗']);
        $imagePath=storeUploadedProductImage($_FILES['image']);
      }
      $q=$pdo->prepare('UPDATE Products SET title=?,description=?,image_path=?,price=?,stock_quantity=?,series_id=?,character_id=? WHERE product_id=? AND seller_id=?');
      $q->execute([$title,$description,$imagePath,number_format($priceCents/100,2,'.',''),$quantity,$seriesId,$characterId,$id,$u['user_id']]);
      if($imagePath!==$product['image_path']&&$product['image_path']){
        $old=__DIR.'/'.$product['image_path'];if(is_file($old)&&str_starts_with($product['image_path'],'product_image/'))unlink($old);
      }
      $pdo->commit();
      out(200,['message'=>'商品資料已更新','product_id'=>$id]);
    }
    if(($parts[2]??'')==='restore'){
      if($product['delisting_reason']==='admin'){$pdo->rollBack();out(403,['message'=>'此商品由管理員強制下架，只有管理員可以重新上架']);}
      if($product['stock_status']!=='已下架'){$pdo->commit();out(200,['message'=>'商品目前已上架','product_id'=>$id]);}
      if($product['delisting_reason']!=='seller'||$product['stock_status_before_delisting']!=='販售中'||(int)$product['stock_quantity']<1){$pdo->rollBack();out(400,['message'=>'商品目前無可售庫存，無法恢復上架']);}
      $q=$pdo->prepare('UPDATE Products SET stock_status=\'販售中\',delisting_reason=NULL,stock_status_before_delisting=NULL WHERE product_id=? AND seller_id=? AND stock_status=\'已下架\' AND delisting_reason=\'seller\'');$q->execute([$id,$u['user_id']]);
      $pdo->commit();
      out(200,['message'=>'商品已恢復上架','product_id'=>$id,'stock_status'=>'販售中','delisting_reason'=>null,'stock_status_before_delisting'=>null]);
    }
    if($product['stock_status']==='已下架'){$pdo->commit();out(200,['message'=>'商品已下架','product_id'=>$id]);}
    if($product['stock_status']!=='販售中'){$pdo->rollBack();out(400,['message'=>'已售出商品無法自行下架']);}
    $q=$pdo->prepare('UPDATE Products SET stock_status_before_delisting=stock_status,stock_status=\'已下架\',delisting_reason=\'seller\' WHERE product_id=? AND seller_id=?');$q->execute([$id,$u['user_id']]);
    $q=$pdo->prepare('DELETE FROM Cart WHERE product_id=?');$q->execute([$id]);
    $pdo->commit();
    out(200,['message'=>'商品已下架，並已從買家購物車移除','product_id'=>$id,'stock_status'=>'已下架','delisting_reason'=>'seller']);
  }
  break;

case 'inventory':
  $u=auth($pdo);
  if($method==='GET'){
    $q=$pdo->prepare('SELECT p.*,s.series_name,c.character_name FROM Products p LEFT JOIN Anime_Series s ON s.series_id=p.series_id LEFT JOIN Characters c ON c.character_id=p.character_id WHERE p.seller_id=? ORDER BY p.created_at DESC,p.product_id DESC');
    $q->execute([$u['user_id']]);$products=$q->fetchAll();
    foreach($products as &$product){
      $rq=$pdo->prepare('SELECT r.review_id,r.rating,r.comment,r.created_at,u.username AS reviewer_name FROM Reviews r JOIN Users u ON u.user_id=r.reviewer_id WHERE r.product_id=? ORDER BY r.created_at DESC,r.review_id DESC');
      $rq->execute([(int)$product['product_id']]);$reviews=$rq->fetchAll();
      $product['reviews']=$reviews;
      $product['review_count']=count($reviews);
      $product['review_average']=$reviews?round(array_sum(array_map(fn($r)=>(int)$r['rating'],$reviews))/count($reviews),1):null;
    }
    unset($product);
    out(200,$products);
  }
  break;

case 'seller-orders':
  $u=auth($pdo);
  if($method==='GET'){
    $q=$pdo->prepare('SELECT o.order_id,o.created_at,o.shipping_status,o.payment_status,(SELECT pm.payment_method FROM Payments pm WHERE pm.order_id=o.order_id LIMIT 1) AS payment_method,b.username AS buyer_name,oi.product_id,p.title,oi.quantity,oi.price_at_purchase,(oi.price_at_purchase*oi.quantity) AS line_total FROM Order_Items oi JOIN Orders o ON o.order_id=oi.order_id JOIN Products p ON p.product_id=oi.product_id JOIN Users b ON b.user_id=o.buyer_id WHERE p.seller_id=? ORDER BY o.created_at DESC,o.order_id DESC,oi.order_item_id ASC');
    $q->execute([$u['user_id']]);
    $orders=[];
    foreach($q->fetchAll() as $row){
      $orderId=(int)$row['order_id'];
      if(!isset($orders[$orderId])){
        $orders[$orderId]=[
          'order_id'=>$orderId,
          'created_at'=>$row['created_at'],
          'shipping_status'=>$row['shipping_status'],
          'payment_status'=>$row['payment_status'],
          'payment_method'=>$row['payment_method'],
          'buyer_name'=>$row['buyer_name'],
          'items'=>[]
        ];
      }
      $orders[$orderId]['items'][]=[
        'product_id'=>(int)$row['product_id'],
        'title'=>$row['title'],
        'quantity'=>(int)$row['quantity'],
        'price_at_purchase'=>$row['price_at_purchase'],
        'line_total'=>$row['line_total'],
        'review_id'=>$row['review_id']!==null?(int)$row['review_id']:null,
        'review_rating'=>$row['review_rating']!==null?(int)$row['review_rating']:null,
        'review_comment'=>$row['review_comment']
      ];
    }
    out(200,array_values($orders));
  }
  if($method==='PUT'){
    $b=readJson();
    $orderId=intParam($b['order_id']??($parts[1]??0));
    $status=$b['status']??'shipped';
    if($orderId<1)out(400,['message'=>'訂單編號不正確']);
    $pdo->beginTransaction();
    $q=$pdo->prepare('SELECT 1 FROM Orders o JOIN Order_Items oi ON oi.order_id=o.order_id JOIN Products p ON p.product_id=oi.product_id WHERE o.order_id=? AND p.seller_id=? LIMIT 1');
    $q->execute([$orderId,$u['user_id']]);
    if(!$q->fetch()){ $pdo->rollBack(); out(403,['message'=>'此訂單不屬於你的商品']); }
    $q=$pdo->prepare('SELECT shipping_status FROM Orders WHERE order_id=? FOR UPDATE');
    $q->execute([$orderId]);$order=$q->fetch();
    if(!$order){$pdo->rollBack();out(404,['message'=>'訂單不存在']);}
    if($status==='shipped'||$status==='已出貨'){
      $q=$pdo->prepare('UPDATE Orders SET shipping_status=? WHERE order_id=?');
      $q->execute(['已出貨',$orderId]);
    }else{$pdo->rollBack();out(400,['message'=>'不支援的出貨狀態']);}
    $pdo->commit();
    out(200,['message'=>'商品已出貨','order_id'=>$orderId,'shipping_status'=>'已出貨']);
  }
  break;

case 'support-requests':
  out(410,['message'=>'客服需求表單已停用，請改用客服聊天室']);

case 'cart':
  $u=auth($pdo);
  if($method==='GET'){ $q=$pdo->prepare('SELECT c.*,p.title,p.price,p.stock_quantity FROM Cart c JOIN Products p ON p.product_id=c.product_id WHERE c.user_id=?');$q->execute([$u['user_id']]);out(200,$q->fetchAll()); }
  if($method==='POST'){ $b=readJson();$productId=intParam($b['product_id']??0);$quantity=max(1,intParam($b['quantity']??1,1));if($productId<1)out(400,['message'=>'商品編號不正確']);$pdo->beginTransaction();$q=$pdo->prepare('SELECT stock_status,stock_quantity FROM Products WHERE product_id=? FOR UPDATE');$q->execute([$productId]);$product=$q->fetch();if(!$product||$product['stock_status']!=='販售中'||(int)$product['stock_quantity']<1){$pdo->rollBack();out(400,['message'=>'商品已下架或目前無法購買']);}$q=$pdo->prepare('INSERT INTO Cart(user_id,product_id,quantity) VALUES(?,?,?) ON DUPLICATE KEY UPDATE quantity=quantity+VALUES(quantity)');$q->execute([$u['user_id'],$productId,$quantity]);$pdo->commit();out(200,['message'=>'已加入購物車']); }
  if($method==='PUT'){ $b=readJson();$quantity=filter_var($b['quantity']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);if($quantity===false)out(400,['message'=>'商品數量不正確']);$pdo->beginTransaction();$q=$pdo->prepare('SELECT p.stock_status,p.stock_quantity FROM Cart c JOIN Products p ON p.product_id=c.product_id WHERE c.cart_id=? AND c.user_id=? FOR UPDATE');$q->execute([intParam($b['cart_id']??0),$u['user_id']]);$product=$q->fetch();if(!$product){$pdo->rollBack();out(404,['message'=>'購物車商品不存在']);}if($product['stock_status']!=='販售中'||$quantity>(int)$product['stock_quantity']){$pdo->rollBack();out(400,['message'=>'商品已下架或庫存不足，無法更新數量']);}$q=$pdo->prepare('UPDATE Cart SET quantity=? WHERE cart_id=? AND user_id=?');$q->execute([$quantity,intParam($b['cart_id']),$u['user_id']]);$pdo->commit();out(200,['message'=>'數量已更新']); }
  if($method==='DELETE'){ $id=intParam($_GET['cart_id']??0);$q=$pdo->prepare('DELETE FROM Cart WHERE cart_id=? AND user_id=?');$q->execute([$id,$u['user_id']]);out(200,['message'=>'已移除']); }
  break;

case 'orders':
  $u=auth($pdo);
  if($method==='GET'){
    $id=intParam($_GET['order_id']??0);
    $sql='SELECT o.order_id,o.buyer_id,o.total_amount,o.shipping_status,o.payment_status,o.created_at,(SELECT pm.payment_method FROM Payments pm WHERE pm.order_id=o.order_id LIMIT 1) AS payment_method,oi.order_item_id,oi.product_id,COALESCE(p.title,\'商品已移除\') AS title,oi.quantity,oi.price_at_purchase,(oi.quantity*oi.price_at_purchase) AS line_total,(SELECT r.review_id FROM Reviews r WHERE r.order_id=o.order_id AND r.reviewer_id=? AND r.product_id=oi.product_id LIMIT 1) AS review_id,(SELECT r.rating FROM Reviews r WHERE r.order_id=o.order_id AND r.reviewer_id=? AND r.product_id=oi.product_id LIMIT 1) AS review_rating,(SELECT r.comment FROM Reviews r WHERE r.order_id=o.order_id AND r.reviewer_id=? AND r.product_id=oi.product_id LIMIT 1) AS review_comment FROM Orders o LEFT JOIN Order_Items oi ON oi.order_id=o.order_id LEFT JOIN Products p ON p.product_id=oi.product_id WHERE o.buyer_id=?';
    if($id)$sql.=' AND o.order_id=?';
    $sql.=' ORDER BY o.created_at DESC,o.order_id DESC,oi.order_item_id ASC';
    $q=$pdo->prepare($sql);
    $params=$id?[$u['user_id'],$u['user_id'],$u['user_id'],$u['user_id'],$id]:[$u['user_id'],$u['user_id'],$u['user_id'],$u['user_id']];
    $q->execute($params);
    $orders=[];
    foreach($q->fetchAll() as $row){
      $orderId=(int)$row['order_id'];
      if(!isset($orders[$orderId])){
        $orders[$orderId]=[
          'order_id'=>$orderId,
          'buyer_id'=>(int)$row['buyer_id'],
          'total_amount'=>$row['total_amount'],
          'shipping_status'=>$row['shipping_status'],
          'payment_status'=>$row['payment_status'],
          'payment_method'=>$row['payment_method'],
          'created_at'=>$row['created_at'],
          'items'=>[]
        ];
      }
      if($row['order_item_id']!==null){
        $orders[$orderId]['items'][]=[
          'order_item_id'=>(int)$row['order_item_id'],
          'product_id'=>$row['product_id']!==null?(int)$row['product_id']:null,
          'title'=>$row['title'],
          'quantity'=>(int)$row['quantity'],
          'price_at_purchase'=>$row['price_at_purchase'],
          'line_total'=>$row['line_total'],
          'review_id'=>$row['review_id']!==null?(int)$row['review_id']:null,
          'review_rating'=>$row['review_rating']!==null?(int)$row['review_rating']:null,
          'review_comment'=>$row['review_comment']
        ];
      }
    }
    if($id){$order=reset($orders);if(!$order)out(404,['message'=>'訂單不存在']);out(200,$order);}
    out(200,array_values($orders));
  }
  if($method==='POST'){
    $b=readJson();
    $paymentMethod=$b['payment_method']??'信用卡';
    if(!in_array($paymentMethod,['信用卡','LINE Pay','貨到付款'],true))out(400,['message'=>'付款方式不正確']);
    $pdo->beginTransaction();
    try{
      $cart=$pdo->prepare('SELECT c.*,p.price,p.stock_quantity,p.title FROM Cart c JOIN Products p ON p.product_id=c.product_id WHERE c.user_id=?');$cart->execute([$u['user_id']]);$items=$cart->fetchAll();
      if(!$items)throw new Exception('購物車為空');
      $total=0;$locked=[];
      foreach($items as $item){$q=$pdo->prepare('SELECT product_id,price,stock_quantity,stock_status FROM Products WHERE product_id=? FOR UPDATE');$q->execute([$item['product_id']]);$p=$q->fetch();if(!$p||$p['stock_status']!=='販售中'||$p['stock_quantity']<$item['quantity'])throw new Exception('商品已下架或庫存不足：'.$item['title']);$locked[$item['product_id']]=$item;$total+=(float)$p['price']*$item['quantity'];}
      foreach($items as $item){$bq=$pdo->prepare('SELECT required_product_id FROM Product_Bundles WHERE main_product_id=?');$bq->execute([$item['product_id']]);foreach($bq->fetchAll() as $bundle){if(!isset($locked[(int)$bundle['required_product_id']]))throw new Exception('缺少綁物商品：商品 '.$bundle['required_product_id']);}}
      $q=$pdo->prepare('INSERT INTO Orders(buyer_id,total_amount,payment_status,shipping_status) VALUES(?,?,?,?)');
      $q->execute([$u['user_id'],$total,'已付款','未出貨']);$orderId=(int)$pdo->lastInsertId();
      foreach($items as $item){$q=$pdo->prepare('INSERT INTO Order_Items(order_id,product_id,quantity,price_at_purchase) VALUES(?,?,?,?)');$q->execute([$orderId,$item['product_id'],$item['quantity'],$item['price']]);$q=$pdo->prepare('UPDATE Products SET stock_quantity=stock_quantity-?,stock_status=IF(stock_quantity-?<1,?,?) WHERE product_id=?');$q->execute([$item['quantity'],$item['quantity'],'已售出','販售中',$item['product_id']]);}
      $q=$pdo->prepare('INSERT INTO Payments(order_id,payment_method,transaction_id,amount,status,paid_at) VALUES(?,?,?,?,?,NOW())');
      $q->execute([$orderId,$paymentMethod,'TXN'.time().'-'.$orderId,$total,'已付款']);
      $pdo->prepare('DELETE FROM Cart WHERE user_id=?')->execute([$u['user_id']]);$pdo->commit();out(201,['message'=>'訂單建立成功','order_id'=>$orderId,'total_amount'=>$total]);
    }catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();out(400,['message'=>$e->getMessage()]);}
  }
  break;

case 'payments':
  $u=auth($pdo);if($method==='POST'){$b=readJson();$q=$pdo->prepare('UPDATE Orders SET payment_status=\'已付款\' WHERE order_id=? AND buyer_id=?');$q->execute([(int)$b['order_id'],$u['user_id']]);if(!$q->rowCount())out(404,['message'=>'訂單不存在']);$q=$pdo->prepare('INSERT INTO Payments(order_id,payment_method,transaction_id,amount,status,paid_at) SELECT order_id,?,?,total_amount,\'已付款\',NOW() FROM Orders WHERE order_id=?');$q->execute([$b['payment_method']??'行動支付','TXN'.time(),(int)$b['order_id']]);out(201,['message'=>'付款完成']);}
  break;

case 'wishes':
  if($method==='GET'){$q=$pdo->query('SELECT w.*,u.username,s.series_name FROM Wish_Trades w JOIN Users u ON u.user_id=w.user_id LEFT JOIN Anime_Series s ON s.series_id=w.target_series_id ORDER BY w.created_at DESC');out(200,$q->fetchAll());}
  $u=auth($pdo);
  if($method==='DELETE'){
    $id=intParam($_GET['wish_id']??0);
    $q=$pdo->prepare('DELETE FROM Wish_Trades WHERE wish_id=? AND user_id=?');
    $q->execute([$id,$u['user_id']]);
    if(!$q->rowCount())out(404,['message'=>'留言不存在或無權限刪除']);
    out(200,['message'=>'留言已刪除']);
  }
  $b=readJson();
  if($method==='POST'){
    $description=trim((string)($b['description']??''));
    if($description==='')out(400,['message'=>'請輸入許願內容']);
    if(function_exists('mb_strlen')&&mb_strlen($description,'UTF-8')>1000)out(400,['message'=>'許願內容不可超過1000字']);
    $tradeType=$b['trade_type']??'求換';
    if(!in_array($tradeType,['求換','求購'],true))out(400,['message'=>'許願類型不正確']);
    $targetSeriesId=isset($b['target_series_id'])&&$b['target_series_id']!==''?(int)$b['target_series_id']:null;
    $q=$pdo->prepare('INSERT INTO Wish_Trades(user_id,target_series_id,description,trade_type) VALUES(?,?,?,?)');
    $q->execute([$u['user_id'],$targetSeriesId,$description,$tradeType]);
    out(201,['message'=>'許願文已發布','wish_id'=>$pdo->lastInsertId()]);
  }
  if($method==='PUT'){$id=intParam($_GET['wish_id']??0);$q=$pdo->prepare('UPDATE Wish_Trades SET status=? WHERE wish_id=? AND user_id=?');$q->execute([($_GET['status']??'已達成')==='已達成'?'已達成':'尋找中',$id,$u['user_id']]);out(200,['message'=>'狀態已更新']);}
  break;

case 'reviews':
  if($method==='GET'){
    $productId=intParam($_GET['product_id']??0);
    if($productId<1)out(400,['message'=>'商品編號不正確']);
    $q=$pdo->prepare('SELECT r.review_id,r.rating,r.comment,r.created_at,u.username FROM Reviews r JOIN Users u ON u.user_id=r.reviewer_id WHERE r.product_id=? ORDER BY r.created_at DESC,r.review_id DESC');
    $q->execute([$productId]);out(200,$q->fetchAll());
  }
  $u=auth($pdo);
  if($method==='POST'){
    $b=readJson();$orderId=intParam($b['order_id']??0);$productId=intParam($b['product_id']??0);$rating=intParam($b['rating']??0);$comment=is_string($b['comment']??null)?trim($b['comment']):'';
    if($orderId<1||$productId<1)out(400,['message'=>'訂單或商品編號不正確']);
    if($rating<1||$rating>5)out(400,['message'=>'評分須為1-5星']);
    if(textLength($comment)>1000)out(400,['message'=>'評論不可超過1000字']);
    $q=$pdo->prepare('SELECT o.shipping_status FROM Orders o WHERE o.order_id=? AND o.buyer_id=?');
    $q->execute([$orderId,$u['user_id']]);$order=$q->fetch();
    if(!$order)out(404,['message'=>'訂單不存在']);
    if($order['shipping_status']!=='已出貨')out(400,['message'=>'訂單出貨後才可評價']);
    $q=$pdo->prepare('SELECT oi.product_id,p.seller_id FROM Order_Items oi JOIN Products p ON p.product_id=oi.product_id WHERE oi.order_id=? AND oi.product_id=? LIMIT 1');
    $q->execute([$orderId,$productId]);$item=$q->fetch();
    if(!$item)out(400,['message'=>'商品不在此訂單中']);
    $q=$pdo->prepare('SELECT review_id FROM Reviews WHERE order_id=? AND reviewer_id=? AND product_id=?');
    $q->execute([$orderId,$u['user_id'],$productId]);
    if($q->fetch())out(409,['message'=>'此商品已評價']);
    $q=$pdo->prepare('INSERT INTO Reviews(order_id,reviewer_id,target_user_id,product_id,rating,comment) VALUES(?,?,?,?,?,?)');
    $q->execute([$orderId,$u['user_id'],(int)$item['seller_id'],$productId,$rating,$comment]);
    out(201,['message'=>'評價已新增','review_id'=>(int)$pdo->lastInsertId()]);
  }
  break;

case 'conversations':
  $u=auth($pdo);
  if($method==='GET'){
    $q=$pdo->prepare('SELECT r.room_id,CASE WHEN r.customer_id=? THEN r.seller_id ELSE r.customer_id END AS partner_id,p.username AS partner_name,(SELECT m.content FROM Messages m WHERE m.room_id=r.room_id ORDER BY m.message_id DESC LIMIT 1) AS last_message,(SELECT m.sent_at FROM Messages m WHERE m.room_id=r.room_id ORDER BY m.message_id DESC LIMIT 1) AS last_sent_at FROM Chat_Rooms r JOIN Users p ON p.user_id=CASE WHEN r.customer_id=? THEN r.seller_id ELSE r.customer_id END WHERE (r.customer_id=? OR r.seller_id=?) AND r.status=\'open\' ORDER BY COALESCE((SELECT MAX(m.sent_at) FROM Messages m WHERE m.room_id=r.room_id),r.created_at) DESC,r.room_id DESC');
    $q->execute([$u['user_id'],$u['user_id'],$u['user_id'],$u['user_id']]);
    out(200,$q->fetchAll());
  }
  if($method==='POST'){
    $b=readJson();$partnerId=intParam($b['user_id']??0);
    if($partnerId<1||$partnerId===(int)$u['user_id'])out(400,['message'=>'聯絡對象不正確']);
    $q=$pdo->prepare('SELECT user_id,username FROM Users WHERE user_id=? AND status=\'active\'');
    $q->execute([$partnerId]);$partner=$q->fetch();
    if(!$partner)out(404,['message'=>'找不到可聯絡的使用者']);
    $firstId=min((int)$u['user_id'],$partnerId);$secondId=max((int)$u['user_id'],$partnerId);
    $pdo->beginTransaction();
    try{
      $q=$pdo->prepare('SELECT user_id,status FROM Users WHERE user_id IN (?,?) ORDER BY user_id FOR UPDATE');
      $q->execute([$firstId,$secondId]);
      $lockedUsers=$q->fetchAll();
      if(count($lockedUsers)!==2)throw new RuntimeException('使用者不存在');
      foreach($lockedUsers as $lockedUser){
        if((int)$lockedUser['user_id']===$partnerId&&$lockedUser['status']!=='active'){
          $pdo->rollBack();
          out(404,['message'=>'找不到可聯絡的使用者']);
        }
      }
      $q=$pdo->prepare('SELECT room_id FROM Chat_Rooms WHERE status=\'open\' AND product_id IS NULL AND ((customer_id=? AND seller_id=?) OR (customer_id=? AND seller_id=?)) ORDER BY room_id LIMIT 1 FOR UPDATE');
      $q->execute([$firstId,$secondId,$secondId,$firstId]);$room=$q->fetch();
      if(!$room){
        $q=$pdo->prepare('INSERT INTO Chat_Rooms(customer_id,seller_id) VALUES(?,?)');
        $q->execute([$firstId,$secondId]);$roomId=(int)$pdo->lastInsertId();
      }else{$roomId=(int)$room['room_id'];}
      $pdo->commit();
      out(200,['room_id'=>$roomId,'partner_id'=>$partnerId,'partner_name'=>$partner['username']]);
    }catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();throw $e;}
  }
  break;

case 'messages':
  $u=auth($pdo);$room=intParam($_GET['room_id']??0);
  if($method==='GET'){
    if($room<1)out(400,['message'=>'聊天室編號不正確']);
    $q=$pdo->prepare('SELECT room_id FROM Chat_Rooms WHERE room_id=? AND status=\'open\' AND (customer_id=? OR seller_id=?)');
    $q->execute([$room,$u['user_id'],$u['user_id']]);
    if(!$q->fetch())out(404,['message'=>'聊天室不存在或無權限查看']);
    $q=$pdo->prepare('SELECT m.message_id,m.room_id,m.sender_id,m.receiver_id,m.content,m.sent_at,u.username AS sender_name FROM Messages m JOIN Users u ON u.user_id=m.sender_id WHERE m.room_id=? ORDER BY m.message_id ASC');
    $q->execute([$room]);out(200,$q->fetchAll());
  }
  if($method==='POST'){
    $b=readJson();$room=intParam($b['room_id']??0);$content=is_string($b['content']??null)?trim($b['content']):'';
    if($room<1)out(400,['message'=>'聊天室編號不正確']);
    if($content==='')out(400,['message'=>'請輸入訊息內容']);
    if(textLength($content)>1000)out(400,['message'=>'訊息不可超過1000字']);
    $q=$pdo->prepare('SELECT customer_id,seller_id,product_id FROM Chat_Rooms WHERE room_id=? AND status=\'open\' AND (customer_id=? OR seller_id=?)');
    $q->execute([$room,$u['user_id'],$u['user_id']]);$conversation=$q->fetch();
    if(!$conversation||$conversation['seller_id']===null)out(404,['message'=>'聊天室不存在或無權限傳送訊息']);
    $receiverId=(int)$conversation['customer_id']===(int)$u['user_id']?(int)$conversation['seller_id']:(int)$conversation['customer_id'];
    $q=$pdo->prepare('INSERT INTO Messages(room_id,sender_id,receiver_id,product_id,content) VALUES(?,?,?,?,?)');
    $q->execute([$room,$u['user_id'],$receiverId,$conversation['product_id'],$content]);
    out(201,['message'=>'訊息已送出','message_id'=>(int)$pdo->lastInsertId()]);
  }
  break;

case 'staff-users':
  $u=requireAdmin($pdo);if($method==='GET'){$q=$pdo->query('SELECT user_id,username,email,role,status,created_at FROM Users');out(200,$q->fetchAll());}
  if($method==='PUT'){$b=readJson();$q=$pdo->prepare('UPDATE Users SET status=? WHERE user_id=?');$q->execute([$b['status']==='suspended'?'suspended':'active',(int)$b['user_id']]);out(200,['message'=>'會員狀態已更新']);}
  break;
case 'support-conversations':
  $u=auth($pdo);
  if($method==='GET'){
    if($u['role']==='admin'){
      $u=requireSupportAdmin($pdo);
      $q=$pdo->prepare('SELECT c.conversation_id,c.customer_id,customer.username AS customer_name,customer.email AS customer_email,c.updated_at,(SELECT m.content FROM Support_Messages m WHERE m.conversation_id=c.conversation_id ORDER BY m.message_id DESC LIMIT 1) AS last_message,(SELECT m.sent_at FROM Support_Messages m WHERE m.conversation_id=c.conversation_id ORDER BY m.message_id DESC LIMIT 1) AS last_sent_at FROM Support_Conversations c JOIN Users customer ON customer.user_id=c.customer_id WHERE c.admin_id=? ORDER BY COALESCE((SELECT MAX(m.sent_at) FROM Support_Messages m WHERE m.conversation_id=c.conversation_id),c.created_at) DESC,c.conversation_id DESC');
      $q->execute([$u['user_id']]);out(200,$q->fetchAll());
    }
    if($u['role']!=='customer')out(403,['message'=>'此功能僅供一般會員及客服管理員使用']);
    $q=$pdo->prepare('SELECT c.conversation_id,c.admin_id,c.updated_at,(SELECT m.content FROM Support_Messages m WHERE m.conversation_id=c.conversation_id ORDER BY m.message_id DESC LIMIT 1) AS last_message,(SELECT m.sent_at FROM Support_Messages m WHERE m.conversation_id=c.conversation_id ORDER BY m.message_id DESC LIMIT 1) AS last_sent_at FROM Support_Conversations c WHERE c.customer_id=? ORDER BY c.conversation_id DESC');
    $q->execute([$u['user_id']]);out(200,$q->fetchAll());
  }
  if($method==='POST'){
    if($u['role']!=='customer')out(403,['message'=>'只有一般會員可以建立客服對話']);
    $q=$pdo->prepare('INSERT IGNORE INTO Support_Conversations(customer_id,admin_id) SELECT ?,user_id FROM Users WHERE email=\'admin@whitegoose.com\' AND role=\'admin\' AND status=\'active\'');
    $q->execute([$u['user_id']]);
    $q=$pdo->prepare('SELECT conversation_id,admin_id FROM Support_Conversations WHERE customer_id=?');
    $q->execute([$u['user_id']]);$conversation=$q->fetch();
    if(!$conversation)out(503,['message'=>'客服帳號目前無法使用，請稍後再試']);
    out(200,['conversation_id'=>(int)$conversation['conversation_id'],'admin_id'=>(int)$conversation['admin_id']]);
  }
  break;

case 'support-messages':
  $u=auth($pdo);
  if($u['role']==='admin')$u=requireSupportAdmin($pdo);
  elseif($u['role']!=='customer')out(403,['message'=>'此功能僅供一般會員及客服管理員使用']);
  if($method==='POST'){
    $b=readJson();$conversationId=intParam($b['conversation_id']??0);$content=is_string($b['content']??null)?trim($b['content']):'';
    if($conversationId<1)out(400,['message'=>'客服對話編號不正確']);
    if($content==='')out(400,['message'=>'請輸入訊息內容']);
    if(textLength($content)>1000)out(400,['message'=>'訊息不可超過1000字']);
    $sql='SELECT conversation_id FROM Support_Conversations WHERE conversation_id=? AND '.($u['role']==='admin'?'admin_id=?':'customer_id=?');
    $q=$pdo->prepare($sql);$q->execute([$conversationId,$u['user_id']]);
    if(!$q->fetch())out(404,['message'=>'客服對話不存在或無權限傳送訊息']);
    $q=$pdo->prepare('INSERT INTO Support_Messages(conversation_id,sender_id,content) VALUES(?,?,?)');
    $q->execute([$conversationId,$u['user_id'],$content]);
    out(201,['message'=>'訊息已送出','message_id'=>(int)$pdo->lastInsertId()]);
  }
  if($method==='GET'){
    $conversationId=intParam($_GET['conversation_id']??0);
    if($conversationId<1)out(400,['message'=>'客服對話編號不正確']);
    $sql='SELECT conversation_id FROM Support_Conversations WHERE conversation_id=? AND '.($u['role']==='admin'?'admin_id=?':'customer_id=?');
    $q=$pdo->prepare($sql);$q->execute([$conversationId,$u['user_id']]);
    if(!$q->fetch())out(404,['message'=>'客服對話不存在或無權限查看']);
    $q=$pdo->prepare('SELECT m.message_id,m.conversation_id,m.sender_id,m.content,m.sent_at,u.username AS sender_name,u.role AS sender_role FROM Support_Messages m JOIN Users u ON u.user_id=m.sender_id WHERE m.conversation_id=? ORDER BY m.message_id ASC');
    $q->execute([$conversationId]);out(200,$q->fetchAll());
  }
  break;

case 'staff-products':
  $u=requireAdmin($pdo);
  if($method==='GET'){
    $q=$pdo->query('SELECT p.product_id,p.seller_id,p.title,p.price,p.stock_quantity,p.stock_status,p.delisting_reason,p.stock_status_before_delisting,p.created_at,u.username AS seller_name,u.email AS seller_email FROM Products p JOIN Users u ON u.user_id=p.seller_id ORDER BY p.created_at DESC,p.product_id DESC');
    out(200,$q->fetchAll());
  }
  if($method==='PUT'){
    $id=intParam($parts[1]??0);$action=$parts[2]??'';$b=readJson();
    if($id<1)out(400,['message'=>'商品編號不正確']);
    if(!in_array($action,['force-delisting','restore'],true))out(400,['message'=>'商品管理操作不正確']);
    $pdo->beginTransaction();
    $q=$pdo->prepare('SELECT stock_status,delisting_reason,stock_status_before_delisting,stock_quantity FROM Products WHERE product_id=? FOR UPDATE');$q->execute([$id]);$product=$q->fetch();
    if(!$product){$pdo->rollBack();out(404,['message'=>'商品不存在']);}
    if($action==='force-delisting'){
      $q=$pdo->prepare('UPDATE Products SET stock_status_before_delisting=CASE WHEN stock_status=\'已下架\' THEN COALESCE(stock_status_before_delisting,IF(stock_quantity>0,\'販售中\',\'已售出\')) ELSE stock_status END,stock_status=\'已下架\',delisting_reason=\'admin\' WHERE product_id=?');$q->execute([$id]);
      $q=$pdo->prepare('DELETE FROM Cart WHERE product_id=?');$q->execute([$id]);
      $pdo->commit();out(200,['message'=>'商品已由管理員強制下架','product_id'=>$id,'stock_status'=>'已下架','delisting_reason'=>'admin']);
    }
    if($product['stock_status']!=='已下架'||$product['delisting_reason']!=='admin'){$pdo->rollBack();out(403,['message'=>'只有管理員強制下架的商品可由此功能重新上架']);}
    $restoreStatus=$product['stock_status_before_delisting']??((int)$product['stock_quantity']>0?'販售中':'已售出');
    if($restoreStatus==='販售中'&&(int)$product['stock_quantity']<1)$restoreStatus='已售出';
    $q=$pdo->prepare('UPDATE Products SET stock_status=?,delisting_reason=NULL,stock_status_before_delisting=NULL WHERE product_id=?');$q->execute([$restoreStatus,$id]);
    $pdo->commit();out(200,['message'=>$restoreStatus==='販售中'?'商品已重新上架':'商品已解除強制下架，目前已售出','product_id'=>$id,'stock_status'=>$restoreStatus,'delisting_reason'=>null,'stock_status_before_delisting'=>null]);
  }
  break;
case 'staff-series':
case 'staff-characters':
case 'staff-orders':
  requireAdmin($pdo);out(200,['message'=>'管理端資料可由 /staff-* 路由擴充','resource'=>$resource]);
default:
  out(404,['message'=>'Unknown API resource']);
}
