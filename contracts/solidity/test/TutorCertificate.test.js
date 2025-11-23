const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("TutorCertificate", function () {
  let owner, addr1, addr2;
  let contract;

  beforeEach(async function () {
    [owner, addr1, addr2] = await ethers.getSigners();
    const TC = await ethers.getContractFactory("TutorCertificate");
    contract = await TC.deploy("TutorChain Cert", "TUT");
    await contract.waitForDeployment();
  });

  it("owner is initial issuer", async function () {
    expect(await contract.issuer()).to.equal(owner.address);
  });

  it("owner can mint and certificate fields are correct", async function () {
    const tokenURI = "ipfs://test-uri";
    await expect(contract.connect(owner).mintCertificate(addr1.address, tokenURI, 95, "Intro to DeFi"))
      .to.emit(contract, "CertificateMinted")
      .withArgs(addr1.address, 1, "Intro to DeFi", 95);

    expect(await contract.totalCertifications()).to.equal(1);

    const cert = await contract.getCertificate(1);
    expect(cert[0]).to.equal(95);
    expect(cert[1]).to.equal("Intro to DeFi");
    // cert[2] is a uint256 timestamp > 0
    expect(Number(cert[2])).to.be.greaterThan(0);

    expect(await contract.tokenURI(1)).to.equal(tokenURI);
  });

  it("non-issuer cannot mint", async function () {
    await expect(
      contract.connect(addr1).mintCertificate(addr1.address, "ipfs://x", 50, "Course C")
    ).to.be.revertedWith("Not authorized to mint");
  });

  it("owner can set issuer and new issuer can mint", async function () {
    await contract.connect(owner).setIssuer(addr1.address);
    expect(await contract.issuer()).to.equal(addr1.address);

    await contract.connect(addr1).mintCertificate(addr2.address, "ipfs://y", 80, "Course 2");
    expect(await contract.totalCertifications()).to.equal(1);
  });

  it("burn removes token and its metadata", async function () {
    await contract.connect(owner).mintCertificate(owner.address, "ipfs://b", 60, "Course 3");
    expect(await contract.totalCertifications()).to.equal(1);
    await contract.connect(owner).burn(1);
    expect(await contract.balanceOf(owner.address)).to.equal(0);
    // tokenURI and getCertificate should revert for nonexistent token
    await expect(contract.tokenURI(1)).to.be.reverted;
    await expect(contract.getCertificate(1)).to.be.reverted;
  });
});
