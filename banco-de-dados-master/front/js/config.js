// front/js/config.js
const firebaseConfig = {
    apiKey: "AIzaSyA52IzFDAiypMvF-QJI6jJ2KBCULbqeLhY",
    authDomain: "controle-de-estoque-4a308.firebaseapp.com",
    projectId: "controle-de-estoque-4a308",
    storageBucket: "controle-de-estoque-4a308.firebasestorage.app",
    messagingSenderId: "655351492602",
    appId: "1:655351492602:web:970909d2f040a34d167e43",
    databaseURL: "https://controle-de-estoque-4a308-default-rtdb.firebaseio.com/"
};

// Inicializa o Firebase para o Front-end
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.database();