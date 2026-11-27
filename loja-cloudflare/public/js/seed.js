(function (root, factory) {
  const products = factory();
  if (typeof module === 'object' && module.exports) module.exports = products;
  else root.LOJA_SEED = products;
})(globalThis, function () {
  const image = id => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=80`;
  return [
    {id:1,nome:"Anel solitário zircônia",categoria:"Anéis",preco:189.90,precoAntigo:239.90,estoque:4,imagem:image('photo-1605100804763-247f67b3557e'),desc:"Anel solitário com zircônia de lapidação brilhante, banhado a ouro 18k.\nAcompanha caixa para presente."},
    {id:2,nome:"Colar ponto de luz",categoria:"Colares",preco:149.90,precoAntigo:null,estoque:6,opcoes:[{nome:"Letra do pingente",vals:"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map(r=>({r}))},{nome:"Cor",vals:[{r:"Dourado"},{r:"Prata"},{r:"Rosé",p:10}]}],imagem:image('photo-1599643478518-a784e5dc4c8f'),desc:"Colar delicado com pingente de ponto de luz. Corrente de 45 cm, banho de ouro 18k."},
    {id:3,nome:"Bracelete prego cravejado",categoria:"Pulseiras",preco:219.00,precoAntigo:null,estoque:0,imagem:image('photo-1611591437281-460bfbe1220a'),desc:"Bracelete no formato prego, cravejado com zircônias. Aço inoxidável, não escurece."},
    {id:4,nome:"Relógio dourado à prova d'água",categoria:"Relógios",preco:259.00,precoAntigo:329.00,estoque:5,imagem:image('photo-1523170335258-f5ed11844a49'),desc:"Relógio dourado com caixa em aço e resistência à água. Ótima escolha para presentear."}
  ];
});
