const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

const usuarios = new Map();

app.get("/health", (req, res) => {
  res.json({ ok: true, message: "Servidor funcionando" });
});

function obtenerUsuariosDeSala(sala) {
  return Array.from(usuarios.values()).filter(u => u.sala === sala);
}

io.on("connection", (socket) => {
  console.log("Usuario conectado:", socket.id);

  socket.on("registrarUsuario", (data) => {
    const { nombre, sala } = data;
    
    const usuario = {
      id: socket.id,
      nombre: nombre || "Anónimo",
      sala: sala || "general"
    };

    usuarios.set(socket.id, usuario);

    socket.join(usuario.sala);

    io.to(usuario.sala).emit("usuariosActualizados", obtenerUsuariosDeSala(usuario.sala));
    io.to(usuario.sala).emit("mensajeSistema", `${usuario.nombre} se unió a la sala`);
  });

  socket.on("cambiarSala", (nuevaSala) => {
    const usuario = usuarios.get(socket.id);
    if (!usuario) return;

    const salaAnterior = usuario.sala;

    socket.leave(salaAnterior);
    io.to(salaAnterior).emit("mensajeSistema", `${usuario.nombre} ha dejado la sala`);

    usuario.sala = nuevaSala;
    
    socket.join(nuevaSala);
    io.to(nuevaSala).emit("mensajeSistema", `${usuario.nombre} se unió a la sala`);

    io.to(salaAnterior).emit("usuariosActualizados", obtenerUsuariosDeSala(salaAnterior));
    io.to(nuevaSala).emit("usuariosActualizados", obtenerUsuariosDeSala(nuevaSala));
  });


  socket.on("mensajeGlobal", (data) => {
    const usuario = usuarios.get(socket.id);
    if (!usuario) return;

    io.to(usuario.sala).emit("mensajeGlobal", {
      usuario: usuario.nombre,
      mensaje: data.mensaje,
      hora: new Date().toLocaleTimeString()
    });
  });

  socket.on("mensajePrivado", (data) => {
    io.to(data.destinoId).emit("mensajePrivado", {
      usuario: data.usuario,
      mensaje: data.mensaje,
      hora: new Date().toLocaleTimeString()
    });
  });

  socket.on("disconnect", () => {
    const usuario = usuarios.get(socket.id);
    usuarios.delete(socket.id);

    if (usuario) {
      io.to(usuario.sala).emit("usuariosActualizados", obtenerUsuariosDeSala(usuario.sala));
      io.to(usuario.sala).emit("mensajeSistema", `${usuario.nombre} se desconectó`);
    }

    console.log("Usuario desconectado:", socket.id);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Servidor escuchando en puerto ${PORT}`);
});