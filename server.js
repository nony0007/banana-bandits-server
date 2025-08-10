import http from 'http';
import express from 'express';
import { Server } from 'socket.io';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  path: '/socket.io',
  cors: { origin: '*', methods: ['GET','POST'], allowedHeaders: ['*'], credentials: false }
});


// simple health
app.get('/', (_,res)=>res.send('Banana Bandits server OK'));

const players = new Map(); // id -> {id,name,x,z,rotY}
let bananas = []; // {id,x,z,takenBy:null}

function spawnBananas(n=35){
  bananas = [];
  for(let i=0;i<n;i++){
    const r = 180 * Math.sqrt(Math.random()); // denser near center
    const a = Math.random()*Math.PI*2;
    const x = Math.cos(a)*r;
    const z = Math.sin(a)*r;
    bananas.push({id:i, x: Number(x.toFixed(2)), z: Number(z.toFixed(2)), takenBy:null});
  }
}
spawnBananas();

io.on('connection', (socket)=>{
  const id = socket.id;

  socket.on('join', ({name})=>{
    const p = {id, name: String(name||'Player').slice(0,16), x: 0, z: 0, rotY: 0};
    players.set(id, p);
    // send initial world
    socket.emit('init', { players: Object.fromEntries(players), bananas });
    // announce to others
    socket.broadcast.emit('playerJoined', p);
  });

  socket.on('move', (data)=>{
    const p = players.get(id);
    if(!p) return;
    p.x = Number((data?.x??p.x).toFixed(3));
    p.z = Number((data?.z??p.z).toFixed(3));
    p.rotY = Number((data?.rotY??p.rotY).toFixed(3));
    socket.broadcast.emit('playerMoved', p);
  });

  socket.on('pickup', ({bananaId})=>{
    const p = players.get(id);
    const b = bananas.find(b=>b.id===bananaId);
    if(!p || !b || b.takenBy) return;
    const dx = p.x - b.x; const dz = p.z - b.z;
    const dist = Math.sqrt(dx*dx + dz*dz);
    if(dist < 1.8){
      b.takenBy = id;
      io.emit('bananaPicked', {bananaId: b.id, playerId: id});
    }
  });

  socket.on('throwPeel', ({x,z})=>{
    io.emit('peelThrown', {x, z, by: id});
  });

  socket.on('disconnect', ()=>{
    players.delete(id);
    socket.broadcast.emit('playerLeft', id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, ()=> console.log('Banana Bandits server listening on', PORT));
