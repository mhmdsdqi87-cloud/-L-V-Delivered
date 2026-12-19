#!/bin/bash
# ÉLÉVÉ — final QA screenshot set
set -e
QA=/home/z/my-project/scripts/eleve/qa
BASE="http://localhost:8901/index.html"
mkdir -p "$QA"
ab(){ agent-browser "$@" >/dev/null 2>&1; }

# desktop home (scroll through so reveals fire, then back to top)
ab set viewport 1440 900
ab open "$BASE"
sleep 1
agent-browser eval "(async()=>{for(let i=0;i<9;i++){window.scrollBy(0,650);await new Promise(r=>setTimeout(r,150));}window.scrollTo(0,0);return 'ok'})()" >/dev/null 2>&1
sleep 0.5
ab screenshot "$QA/1-home-hero.png"
agent-browser eval "window.scrollTo(0,document.body.scrollHeight*0.35)" >/dev/null 2>&1; sleep 0.6
ab screenshot "$QA/2-home-arrivals.png"

# product page
ab open "$BASE#/product/double-faced-wool-coat"
sleep 1
ab screenshot "$QA/3-pdp.png"

# cart drawer with item
agent-browser eval "(()=>{const b=Array.from(document.querySelectorAll('#size-row .size-btn')).find(x=>!x.disabled); b.click(); document.getElementById('add-btn').click(); return 'added'})()" >/dev/null 2>&1
sleep 0.8
ab screenshot "$QA/4-cart-drawer.png"

# checkout review step
agent-browser eval "(()=>{ELV.CartDrawer.close(); ELV.state.co={step:3,contact:{name:'Mara Ellison',email:'customer@eleve.demo',phone:'+1 555'},address:{name:'Mara',phone:'+1 555',country:'United States',state:'NY',city:'New York',zip:'10012',address:'12 Crosby Street',instructions:''},methodId:'std'}; ELV.Router.rerender(); return 'ok'})()" >/dev/null 2>&1
sleep 0.8
ab screenshot "$QA/5-checkout-review.png"

# test gateway
agent-browser eval "(()=>{ELV.state.draftCoupon=null; ELV.Cart.clear(); ELV.Cart.add('v_csw-prl-m',1); ELV.state.co={step:3,contact:{name:'QA',email:'qa@eleve.demo',phone:'+1 555'},address:{name:'QA',phone:'+1 555',country:'US',state:'NY',city:'NYC',zip:'10012',address:'1 QA St',instructions:''},methodId:'std'}; ELV.Router.go('#/checkout'); return 'ok'})()" >/dev/null 2>&1
sleep 0.6
agent-browser eval "(()=>{document.getElementById('place-btn').click(); return 'placed'})()" >/dev/null 2>&1
sleep 0.9
ab screenshot "$QA/6-gateway.png"

# admin dashboard
agent-browser eval "ELV.Auth.logout(); ELV.Router.go('#/login')" >/dev/null 2>&1
sleep 0.5
agent-browser eval "(()=>{const f=document.getElementById('login-form'); f.email.value='admin@eleve.demo'; f.password.value='Admin!234'; f.dispatchEvent(new Event('submit',{cancelable:true})); return 'ok'})()" >/dev/null 2>&1
sleep 1
ab open "$BASE#/admin"
sleep 1
ab screenshot "$QA/7-admin-dashboard.png"

# admin inventory
ab open "$BASE#/admin/inventory"
sleep 0.8
ab screenshot "$QA/8-admin-inventory.png"

# FA RTL home mobile
ab set viewport 390 844
agent-browser eval "ELV.Auth.logout()" >/dev/null 2>&1
ab open "$BASE#/"
sleep 0.8
agent-browser eval "ELV.setLocale('fa')" >/dev/null 2>&1
sleep 0.9
ab screenshot "$QA/9-home-fa-rtl-mobile.png"

# EN mobile pdp
agent-browser eval "ELV.setLocale('en')" >/dev/null 2>&1
ab open "$BASE#/product/ivory-silk-slip-dress"
sleep 0.9
ab screenshot "$QA/10-pdp-mobile.png"

ls -la "$QA"/*.png | awk '{print $NF, $5}'
