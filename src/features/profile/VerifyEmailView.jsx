import { useEffect, useRef, useState } from "react";
import { confirmEmailVerification } from "../../auth.js";
import { BrandMark, BrandName } from "../../components/icons.jsx";

// ═══════════════════════════════════════════
// VERIFY EMAIL VIEW (2026-11-20, compte d'abord / classe ensuite)
// Affiché quand l'URL contient ?verify=<jeton> (lien du mail de confirmation). Bypass complet du flow
// normal, comme ResetPasswordView. Le lien s'ouvre souvent dans un AUTRE navigateur que l'appli (client mail
// du téléphone) : cette page ne suppose aucune session et ne demande pas de se reconnecter. L'onglet
// d'origine, lui, relit l'état du compte à son retour au premier plan.
// Français : flux de confiance, comme l'onboarding.
// ═══════════════════════════════════════════
var MSG={
  expired:"Ce lien a expiré (il est valable 24 heures). Ouvre Verse Arena et demande un nouveau mail de confirmation.",
  invalid:"Ce lien n'est plus valable. Si tu as demandé plusieurs mails, utilise le plus récent.",
  no_row:"Aucun compte ne correspond à ce lien.",
  network:"Connexion impossible. Vérifie ton réseau puis réessaie."
};
var JOIN_MSG={
  name_taken:"Ton adresse est confirmée. En revanche, ton pseudo est déjà pris dans cette classe : ouvre Verse Arena pour en choisir un autre et la rejoindre.",
  expired:"Ton adresse est confirmée. La classe que tu voulais rejoindre est terminée.",
  not_started:"Ton adresse est confirmée. La classe que tu voulais rejoindre n'a pas encore commencé : tu pourras la rejoindre depuis ton profil.",
  unknown_code:"Ton adresse est confirmée. Le code de classe saisi n'existe plus."
};
export function VerifyEmailView(p){
  var[state,setState]=useState({busy:true,res:null});
  // Un seul appel : en développement, React rejoue les effets de montage, et le second passage trouverait
  // le jeton déjà consommé.
  var sent=useRef(false);
  function run(){
    setState({busy:true,res:null});
    confirmEmailVerification(p.token).then(function(r){setState({busy:false,res:r});});
  }
  useEffect(function(){
    if(sent.current)return;
    sent.current=true;
    run();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  var r=state.res;
  var ok=!!(r&&r.ok);
  // Panne réseau ou serveur : le lien n'y est pour rien, ne pas le dire « non valable ».
  var linkFault=!!r&&!!MSG[r.error]&&r.error!=="network";
  var title=state.busy?"Confirmation en cours…":ok?"Adresse confirmée":linkFault?"Lien non valable":"Confirmation impossible";
  var text=state.busy?"Un instant."
    :ok?(r.join_error?(JOIN_MSG[r.join_error]||"Ton adresse est confirmée.")
      :r.joined?("Merci"+(r.name?" "+r.name:"")+" ! Ton adresse est confirmée et tu as rejoint la classe "+r.joined+".")
      :("Merci"+(r.name?" "+r.name:"")+" ! Ton adresse est confirmée."))
    :(MSG[r&&r.error]||"La confirmation a échoué. Réessaie dans un instant.");
  return(<div className="enter onboard-shell" style={{padding:"48px 20px",maxWidth:420,margin:"0 auto",textAlign:"center"}}>
    <div style={{marginBottom:14,display:"flex",justifyContent:"center"}}><BrandMark size={64}/></div>
    <div style={{marginBottom:24,display:"flex",justifyContent:"center"}}><BrandName size={30}/></div>
    <h1 className="out" style={{fontWeight:800,fontSize:24,marginBottom:12,color:ok||state.busy?"var(--gold)":"var(--red)"}}>{title}</h1>
    <p style={{color:"var(--t2)",fontSize:14,lineHeight:1.6,marginBottom:24}}>{text}</p>
    {!state.busy&&<button className="btn1" onClick={function(){window.location.href="/";}}
      style={{width:"100%",fontSize:15,padding:"14px 20px"}}>{"Ouvrir Verse Arena"}</button>}
    {!state.busy&&!ok&&!linkFault&&<button className="btn2" onClick={run}
      style={{width:"100%",fontSize:13,padding:"11px 16px",marginTop:10}}>{"Réessayer"}</button>}
    {ok&&<p style={{color:"var(--t3)",fontSize:12,lineHeight:1.5,marginTop:16}}>{"Si l'appli est déjà ouverte ailleurs, elle se mettra à jour toute seule. Tu peux fermer cette page."}</p>}
  </div>);
}
