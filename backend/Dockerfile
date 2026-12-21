# Imagem da API KhazObras (usada no Render como "Web Service" com runtime Docker).
# Contexto de build = pasta backend/ (no Render: Root Directory = backend, Dockerfile Path = ./Dockerfile).
# Nenhum segredo entra na imagem: tudo vem de variaveis de ambiente em tempo de execucao.
# Guia completo: docs/DEPLOY-RENDER.md

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Restaura primeiro (so os .csproj) para aproveitar o cache de camadas.
COPY src/KhazObras.Domain/KhazObras.Domain.csproj src/KhazObras.Domain/
COPY src/KhazObras.Application/KhazObras.Application.csproj src/KhazObras.Application/
COPY src/KhazObras.Infrastructure/KhazObras.Infrastructure.csproj src/KhazObras.Infrastructure/
COPY src/KhazObras.Api/KhazObras.Api.csproj src/KhazObras.Api/
RUN dotnet restore src/KhazObras.Api/KhazObras.Api.csproj

COPY src/ src/
RUN dotnet publish src/KhazObras.Api/KhazObras.Api.csproj -c Release -o /app/publish --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

# PDF consolidado (QuestPDF/SkiaSharp): no Linux precisa de libfontconfig1 e de fontes do sistema (acentos do portugues).
# Camada propria, ANTES do COPY da publicacao, para o cache nao ser invalidado a cada build do codigo. Roda como root:
# a troca para o usuario "app" vem depois. Este Dockerfile continua NUNCA compilado/testado (sem Docker onde foi escrito).
RUN apt-get update \
    && apt-get install -y --no-install-recommends libfontconfig1 fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/publish .

ENV ASPNETCORE_ENVIRONMENT=Production

# A imagem aspnet traz o usuario sem privilegios "app".
USER app

# O Render injeta PORT (e exige escutar em 0.0.0.0). Sem PORT (docker run local), usa 8080.
# Forma com "sh -c" para a variavel ser expandida; "exec" faz o dotnet receber os sinais de parada.
ENTRYPOINT ["sh", "-c", "ASPNETCORE_URLS=http://0.0.0.0:${PORT:-8080} exec dotnet KhazObras.Api.dll"]
